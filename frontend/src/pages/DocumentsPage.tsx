import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  DatabaseZap,
  FileCode2,
  FileText,
  Folder,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, EmptyState } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { api, getApiErrorMessage } from '../lib/api';
import { cn, formatBytes, formatDateTime } from '../lib/utils';
import type { DocumentItem, IngestRun, ModelsResponse } from '../types/api';

const ALLOWED_EXTS = ['.pdf', '.docx', '.txt', '.md'];

function getFileExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toUpperCase() : 'FILE';
}

export function DocumentsPage() {
  const { isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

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

  const totalBytes = documents.reduce((acc, d) => acc + (d.size_bytes || 0), 0);
  const latestRun = ingestRuns[0];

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
        toast.success(`Đã tải lên ${successCount} tài liệu. Nhấn "Chạy Ingest nền" để cập nhật chỉ mục.`);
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
      toast.success(`Đã xóa ${doc.filename}. Hãy chạy lại Ingest để cập nhật Vector DB.`);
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
      <div className="mx-auto max-w-6xl space-y-6 animate-fade-up">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">Kho tài liệu tri thức</h1>
            <p className="mt-1 text-sm text-ink-muted">
              Quản lý tài liệu nội bộ, khử nhiễu PDF tự động và đồng bộ chỉ mục Vector Database.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void queryClient.invalidateQueries({ queryKey: ['documents'] })}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Đồng bộ ngay
          </Button>
        </div>

        {/* Summary Strip */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Card className="p-4 flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-ink-muted">Tổng tài liệu</p>
              <p className="font-mono text-lg font-bold text-ink tabular-nums">{documents.length}</p>
            </div>
          </Card>

          <Card className="p-4 flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-accent">
              <HardDrive className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs text-ink-muted">Tổng dung lượng</p>
              <p className="font-mono text-lg font-bold text-ink tabular-nums">{formatBytes(totalBytes)}</p>
            </div>
          </Card>

          <Card className="p-4 flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-success">
              <DatabaseZap className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-ink-muted">Chỉ mục gần nhất</p>
              <p className="truncate font-mono text-sm font-semibold text-ink">
                {latestRun ? `${latestRun.embedding}/${latestRun.store} (${latestRun.chunks_count ?? 0} chunks)` : 'Chưa chạy'}
              </p>
            </div>
          </Card>
        </div>

        {/* Active Background Ingest Banner */}
        {activeRun && activeRun.status === 'running' && (
          <div className="flex items-center gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3.5 text-sm text-brand">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>
              Đang lập chỉ mục nền cho <strong className="font-mono">{activeRun.embedding}</strong> /{' '}
              <strong className="font-mono">{activeRun.store}</strong>... Trạng thái sẽ tự cập nhật khi hoàn tất.
            </span>
          </div>
        )}

        {/* Admin Bento: Upload + Ingest */}
        {isAdmin && (
          <div className="grid gap-4 lg:grid-cols-12">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={cn(
                'lg:col-span-8 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl border-2 border-dashed p-6 transition-all',
                dragging
                  ? 'border-brand bg-brand-soft/60'
                  : 'border-line hover:border-line-strong bg-surface',
              )}
            >
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <UploadCloud className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-sm font-semibold text-ink">
                    Tải tài liệu mới lên <span className="font-mono text-brand">data/raw</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {['PDF', 'DOCX', 'TXT', 'MD'].map((ext) => (
                      <span
                        key={ext}
                        className="rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted"
                      >
                        .{ext}
                      </span>
                    ))}
                    <span className="text-xs text-ink-muted">· tối đa 20 MB</span>
                  </div>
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
                <Button type="button" loading={uploading} onClick={() => fileInputRef.current?.click()}>
                  Chọn tài liệu
                </Button>
              </div>
            </div>

            <Card className="lg:col-span-4 p-5 flex flex-col justify-between gap-3.5">
              <div className="flex items-center gap-2">
                <DatabaseZap className="h-4 w-4 text-brand" aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-ink">Xây dựng chỉ mục</h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Chọn Embedding để Ingest"
                  value={embedding}
                  onChange={(e) => setEmbedding(e.target.value)}
                  className="h-9 rounded-xl border border-line bg-canvas px-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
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
                  className="h-9 rounded-xl border border-line bg-canvas px-2.5 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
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
                size="md"
              >
                Chạy Ingest nền
              </Button>
            </Card>
          </div>
        )}

        {/* Document List */}
        <Card className="overflow-hidden">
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
                className="h-9 w-full rounded-xl border border-line bg-canvas pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <div className="inline-flex items-center rounded-xl border border-line bg-canvas p-0.5 text-xs">
              {[
                { value: '', label: 'Tất cả' },
                { value: 'raw', label: 'data/raw' },
                { value: 'docs', label: 'data/docs' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFolderFilter(opt.value)}
                  className={cn(
                    'rounded-lg px-3 py-1 font-medium transition-colors cursor-pointer',
                    folderFilter === opt.value
                      ? 'bg-surface text-ink shadow-2xs'
                      : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-14 text-sm text-ink-muted gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-brand" />
              Đang tải danh sách tài liệu...
            </div>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Chưa có tài liệu nào"
              description={
                isAdmin
                  ? 'Hãy kéo thả file PDF, DOCX, TXT hoặc MD vào khung tải lên phía trên rồi chạy Ingest.'
                  : 'Quản trị viên chưa tải lên tài liệu nội bộ nào.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Tài liệu</th>
                    <th className="px-4 py-3">Thư mục</th>
                    <th className="px-4 py-3">Dung lượng</th>
                    <th className="px-4 py-3">Ngày cập nhật</th>
                    {isAdmin && <th className="px-4 py-3 text-right">Thao tác</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {documents.map((doc) => {
                    const ext = getFileExt(doc.filename);
                    return (
                      <tr key={doc.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={cn(
                                'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold',
                                ext === 'PDF'
                                  ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                                  : ext === 'DOCX'
                                    ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
                                    : 'bg-surface-muted text-ink-muted',
                              )}
                            >
                              {ext === 'MD' ? <FileCode2 className="h-4 w-4" /> : ext}
                            </span>
                            <span className="font-mono text-xs font-medium text-ink">{doc.filename}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={doc.folder === 'raw' ? 'brand' : 'neutral'}>
                            <Folder className="h-3 w-3" />
                            {doc.folder}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
                          {formatBytes(doc.size_bytes)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-ink-muted tabular-nums">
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
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Admin Ingest Runs History */}
        {isAdmin && (
          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-ink">Lịch sử lập chỉ mục gần đây</h2>
              <Badge tone="neutral">{ingestRuns.length} lượt</Badge>
            </div>
            {ingestRuns.length === 0 ? (
              <p className="p-8 text-center text-xs text-ink-muted">Chưa có lịch sử lập chỉ mục nào.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <tr>
                      <th className="px-4 py-2.5">Embedding / Store</th>
                      <th className="px-4 py-2.5">Trạng thái</th>
                      <th className="px-4 py-2.5">Kết quả</th>
                      <th className="px-4 py-2.5">Thời gian</th>
                      <th className="px-4 py-2.5">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {ingestRuns.map((run) => (
                      <tr key={run.id} className="hover:bg-surface-muted/40 transition-colors">
                        <td className="px-4 py-3 font-mono font-medium text-ink">
                          {run.embedding} / {run.store}
                        </td>
                        <td className="px-4 py-3">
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
                        <td className="px-4 py-3 font-mono text-ink-muted tabular-nums">
                          {run.files_count ?? '—'} files · {run.chunks_count ?? '—'} chunks
                        </td>
                        <td className="px-4 py-3 font-mono text-ink-muted tabular-nums">
                          {formatDateTime(run.created_at)}
                        </td>
                        <td className="px-4 py-3 text-danger max-w-xs truncate">
                          {run.errors?.length ? run.errors.join('; ') : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
