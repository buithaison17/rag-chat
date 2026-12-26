import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseZap,
  FileText,
  Folder,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, EmptyState } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { api, getApiErrorMessage } from '../lib/api';
import { formatBytes, formatDateTime } from '../lib/utils';
import type { DocumentItem, IngestRun, ModelsResponse } from '../types/api';

const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.md'];

export function DocumentsPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  // Ingest controls
  const [embedding, setEmbedding] = useState('gemini');
  const [store, setStore] = useState('chroma');
  const [triggeringIngest, setTriggeringIngest] = useState(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);

  const { data: models } = useQuery({
    queryKey: ['models'],
    queryFn: async () => (await api.get<ModelsResponse>('/api/models')).data,
  });

  const { data: documents = [], isLoading } = useQuery({
    queryKey: ['documents', search, folderFilter],
    queryFn: async () =>
      (
        await api.get<DocumentItem[]>('/api/documents', {
          params: {
            q: search.trim() || undefined,
            folder: folderFilter || undefined,
          },
        })
      ).data,
  });

  const { data: ingestRuns = [] } = useQuery({
    queryKey: ['ingest-runs'],
    queryFn: async () => (await api.get<IngestRun[]>('/api/ingest/runs', { params: { limit: 10 } })).data,
    enabled: isAdmin,
  });

  // Poll background ingest run status every 2s until finished
  const { data: activeRun } = useQuery({
    queryKey: ['ingest-run', activeRunId],
    queryFn: async () => (await api.get<IngestRun>(`/api/ingest/runs/${activeRunId}`)).data,
    enabled: Boolean(activeRunId) && isAdmin,
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
  });

  useEffect(() => {
    if (!activeRun || activeRun.status === 'running') return;
    if (activeRun.status === 'success') {
      toast.success(
        `Lập chỉ mục thành công (${activeRun.embedding}/${activeRun.store}): ${activeRun.chunks_count ?? 0} chunks`,
      );
    } else if (activeRun.status === 'failed') {
      toast.error(`Lập chỉ mục thất bại: ${activeRun.errors?.[0] || 'Lỗi không xác định'}`);
    }
    void queryClient.invalidateQueries({ queryKey: ['ingest-runs'] });
    setActiveRunId(null);
  }, [activeRun, queryClient]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    let successCount = 0;
    try {
      for (const file of Array.from(files)) {
        const lower = file.name.toLowerCase();
        if (!ALLOWED_EXTS.some((ext) => lower.endsWith(ext))) {
          toast.error(`Định dạng không hỗ trợ: ${file.name}. Chỉ nhận PDF, DOCX, TXT, MD.`);
          continue;
        }
        const formData = new FormData();
        formData.append('file', file);
        await api.post('/api/documents', formData);
        successCount += 1;
      }
      if (successCount > 0) {
        toast.success(`Đã tải lên ${successCount} tài liệu. Hãy chạy Lập chỉ mục (Ingest) để cập nhật Vector DB.`);
        await queryClient.invalidateQueries({ queryKey: ['documents'] });
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Tải tài liệu thất bại'));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (isAdmin) void handleUploadFiles(e.dataTransfer.files);
  };

  const handleDelete = async (doc: DocumentItem) => {
    if (!window.confirm(`Xóa tài liệu "${doc.filename}" khỏi kho dữ liệu?`)) return;
    try {
      await api.delete(`/api/documents/${doc.id}`);
      toast.success(`Đã xóa ${doc.filename}. Hãy chạy lại Ingest để cập nhật chỉ mục.`);
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa tài liệu'));
    }
  };

  const handleIngest = async () => {
    setTriggeringIngest(true);
    try {
      const { data } = await api.post<IngestRun>('/api/ingest', {
        embedding,
        store,
        background: true,
      });
      setActiveRunId(data.id);
      toast.info(`Đang chạy lập chỉ mục nền cho (${embedding}, ${store})...`);
      await queryClient.invalidateQueries({ queryKey: ['ingest-runs'] });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể kích hoạt lập chỉ mục'));
    } finally {
      setTriggeringIngest(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-ink">Kho tài liệu nội bộ</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Quản lý tài liệu nguồn (PDF, DOCX, TXT, MD) và đồng bộ chỉ mục Vector DB cho hệ thống RAG.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ['documents'] })}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Đồng bộ danh sách
          </Button>
        </div>

        {/* Active background ingest banner */}
        {activeRun && activeRun.status === 'running' && (
          <div className="flex items-center gap-3 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 text-sm text-brand">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>
              Đang lập chỉ mục nền cho <strong className="font-mono">{activeRun.embedding}</strong> /{' '}
              <strong className="font-mono">{activeRun.store}</strong>... Hệ thống sẽ tự cập nhật khi hoàn tất.
            </span>
          </div>
        )}

        {/* Admin Upload + Ingest Bar */}
        {isAdmin && (
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={`lg:col-span-2 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border-2 border-dashed p-5 transition-colors ${
                dragging ? 'border-brand bg-brand-soft/60' : 'border-line bg-surface'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <UploadCloud className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-ink">Tải tài liệu mới lên data/raw</p>
                  <p className="text-xs text-ink-muted">
                    Kéo thả hoặc chọn file PDF, DOCX, TXT, MD (tối đa 20 MB/file)
                  </p>
                </div>
              </div>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".pdf,.docx,.txt,.md"
                  className="hidden"
                  onChange={(e) => void handleUploadFiles(e.target.files)}
                />
                <Button
                  type="button"
                  loading={uploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Chọn tài liệu
                </Button>
              </div>
            </div>

            {/* Trigger Ingest Box */}
            <div className="rounded-xl border border-line bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <DatabaseZap className="h-4 w-4 text-brand" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-ink">Lập chỉ mục (Ingest)</h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Chọn Embedding để Ingest"
                  value={embedding}
                  onChange={(e) => setEmbedding(e.target.value)}
                  className="h-9 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
                >
                  {(models?.embeddings ?? ['gemini', 'bge-m3', 'ada-002', 'phobert']).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Chọn Vector Store để Ingest"
                  value={store}
                  onChange={(e) => setStore(e.target.value)}
                  className="h-9 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
                >
                  {(models?.stores ?? ['chroma', 'faiss']).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                loading={triggeringIngest || Boolean(activeRunId)}
                onClick={() => void handleIngest()}
                className="w-full"
                size="sm"
              >
                Chạy Ingest nền
              </Button>
            </div>
          </div>
        )}

        {/* Filter & Document Table */}
        <section className="rounded-xl border border-line bg-surface overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên tài liệu..."
                aria-label="Tìm theo tên tài liệu"
                className="h-9 w-full rounded-lg border border-line bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Lọc theo thư mục"
                value={folderFilter}
                onChange={(e) => setFolderFilter(e.target.value)}
                className="h-9 rounded-lg border border-line bg-canvas px-3 text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
              >
                <option value="">Tất cả thư mục</option>
                <option value="raw">data/raw</option>
                <option value="docs">data/docs</option>
              </select>
              <Badge tone="neutral">{documents.length} tài liệu</Badge>
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-ink-muted gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
              Đang tải danh sách tài liệu...
            </div>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Chưa có tài liệu nào"
              description={
                isAdmin
                  ? 'Hãy tải lên file PDF, DOCX, TXT hoặc MD ở khu vực phía trên rồi chạy Ingest.'
                  : 'Quản trị viên chưa tải lên tài liệu nội bộ nào.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/70 text-xs font-semibold text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Tên tài liệu</th>
                    <th className="px-4 py-3">Thư mục</th>
                    <th className="px-4 py-3">Dung lượng</th>
                    <th className="px-4 py-3">Ngày cập nhật</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-surface-muted/50 transition-colors">
                      <td className="px-4 py-3 font-medium text-ink">
                        <span className="inline-flex items-center gap-2">
                          <FileText className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
                          <span className="font-mono text-xs">{doc.filename}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={doc.folder === 'raw' ? 'brand' : 'neutral'}>
                          <Folder className="h-3 w-3" />
                          {doc.folder}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                        {formatBytes(doc.size_bytes)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-ink-muted">
                        {formatDateTime(doc.created_at)}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={doc.folder !== 'raw'}
                            title={
                              doc.folder !== 'raw'
                                ? 'Chỉ hỗ trợ xóa tài liệu trong data/raw'
                                : 'Xóa tài liệu'
                            }
                            onClick={() => void handleDelete(doc)}
                            className="text-danger hover:text-danger hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Xóa
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Admin Ingest History */}
        {isAdmin && (
          <section className="rounded-xl border border-line bg-surface overflow-hidden">
            <div className="border-b border-line px-4 py-3.5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink">Lịch sử lập chỉ mục gần đây</h2>
              <Badge tone="neutral">{ingestRuns.length} lượt</Badge>
            </div>
            {ingestRuns.length === 0 ? (
              <p className="p-6 text-center text-xs text-ink-muted">Chưa có lịch sử lập chỉ mục nào.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-canvas/70 text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Embedding / Store</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Files / Chunks</th>
                      <th className="px-4 py-2.5">Thời gian</th>
                      <th className="px-4 py-2.5">Ghi chú lỗi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {ingestRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="px-4 py-2.5 font-mono text-ink">
                          {run.embedding} / {run.store}
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            tone={
                              run.status === 'success'
                                ? 'success'
                                : run.status === 'failed'
                                  ? 'danger'
                                  : 'warning'
                            }
                          >
                            {run.status === 'success' && <CheckCircle2 className="h-3 w-3" />}
                            {run.status === 'failed' && <AlertCircle className="h-3 w-3" />}
                            {run.status === 'running' && <Loader2 className="h-3 w-3 animate-spin" />}
                            {run.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ink-muted">
                          {run.files_count ?? '—'} files · {run.chunks_count ?? '—'} chunks
                        </td>
                        <td className="px-4 py-2.5 font-mono text-ink-muted">
                          {formatDateTime(run.created_at)}
                        </td>
                        <td className="px-4 py-2.5 text-danger max-w-xs truncate">
                          {run.errors?.length ? run.errors.join('; ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
