import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button } from '../components/common/UI';
import { api, getApiErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/utils';
import type { ClassifyResultItem, EvaluateSample, EvaluationRun, ModelsResponse } from '../types/api';

export function EvaluatePage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'ragas' | 'classify'>('ragas');

  // Ragas state
  const [llm, setLlm] = useState('gemini');
  const [embedding, setEmbedding] = useState('gemini');
  const [store, setStore] = useState('chroma');
  const [judge, setJudge] = useState('gemini');
  const [samples, setSamples] = useState<EvaluateSample[]>([
    {
      question: 'Kiến trúc hệ thống RAG gồm mấy tầng?',
      ground_truth: 'Kiến trúc gồm 4 tầng: Presentation, Application, Storage và Infrastructure.',
    },
  ]);
  const [runningEval, setRunningEval] = useState(false);

  // Classify state
  const [classifyModel, setClassifyModel] = useState('phobert');
  const [classifyInput, setClassifyInput] = useState(
    'Câu trả lời rất chính xác và có trích dẫn rõ ràng.\nTrả lời còn thiếu nguồn tài liệu.',
  );
  const [classifying, setClassifying] = useState(false);
  const [classifyResults, setClassifyResults] = useState<ClassifyResultItem[]>([]);

  const { data: models } = useQuery({
    queryKey: ['models'],
    queryFn: async () => (await api.get<ModelsResponse>('/api/models')).data,
  });

  const { data: evalRuns = [] } = useQuery({
    queryKey: ['eval-runs'],
    queryFn: async () => (await api.get<EvaluationRun[]>('/api/evaluate/runs')).data,
  });

  const addSample = () => setSamples((prev) => [...prev, { question: '', ground_truth: '' }]);
  const removeSample = (idx: number) => setSamples((prev) => prev.filter((_, i) => i !== idx));
  const updateSample = (idx: number, field: keyof EvaluateSample, value: string) => {
    setSamples((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
  };

  const handleRunEval = async () => {
    const valid = samples.filter((s) => s.question.trim() && s.ground_truth.trim());
    if (valid.length === 0) {
      toast.error('Vui lòng nhập ít nhất 1 cặp câu hỏi và đáp án chuẩn.');
      return;
    }
    setRunningEval(true);
    try {
      await api.post<EvaluationRun>('/api/evaluate', {
        embedding,
        llm,
        store,
        judge,
        samples: valid,
      });
      toast.success('Đánh giá Ragas hoàn tất và đã lưu lịch sử');
      await queryClient.invalidateQueries({ queryKey: ['eval-runs'] });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Đánh giá Ragas thất bại'));
    } finally {
      setRunningEval(false);
    }
  };

  const handleClassify = async () => {
    const texts = classifyInput
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean);
    if (texts.length === 0) {
      toast.error('Vui lòng nhập ít nhất 1 câu cần phân loại');
      return;
    }
    setClassifying(true);
    try {
      const { data } = await api.post<ClassifyResultItem[]>('/api/classify', {
        texts,
        model: classifyModel,
      });
      setClassifyResults(data.map((item, idx) => ({ ...item, text: item.text || texts[idx] })));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể phân loại cảm xúc'));
    } finally {
      setClassifying(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Đánh giá Ragas & Phân loại cảm xúc</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Đo lường định lượng chất lượng hệ thống RAG (Faithfulness, Relevancy, Context Precision/Recall) và kiểm thử mô hình cảm xúc.
          </p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-line">
          <button
            type="button"
            onClick={() => setActiveTab('ragas')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'ragas'
                ? 'border-brand text-brand'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <FlaskConical className="h-4 w-4" />
            Đánh giá Ragas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('classify')}
            className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'classify'
                ? 'border-brand text-brand'
                : 'border-transparent text-ink-muted hover:text-ink'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            Phân loại cảm xúc (PhoBERT / LSTM)
          </button>
        </div>

        {activeTab === 'ragas' ? (
          <div className="space-y-6">
            <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ink-muted">Embedding</label>
                  <select
                    value={embedding}
                    onChange={(e) => setEmbedding(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs text-ink cursor-pointer"
                  >
                    {(models?.embeddings ?? ['gemini', 'bge-m3', 'ada-002', 'phobert']).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ink-muted">LLM trả lời</label>
                  <select
                    value={llm}
                    onChange={(e) => setLlm(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs text-ink cursor-pointer"
                  >
                    {(models?.llms ?? ['gemini', 'llama3', 'mistral']).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ink-muted">Vector Store</label>
                  <select
                    value={store}
                    onChange={(e) => setStore(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs text-ink cursor-pointer"
                  >
                    {(models?.stores ?? ['chroma', 'faiss']).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-ink-muted">LLM chấm điểm (Judge)</label>
                  <select
                    value={judge}
                    onChange={(e) => setJudge(e.target.value)}
                    className="h-9 w-full rounded-lg border border-line bg-canvas px-2.5 font-mono text-xs text-ink cursor-pointer"
                  >
                    {(models?.llms ?? ['gemini', 'llama3', 'mistral']).map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-ink">Tập mẫu kiểm thử ({samples.length})</h2>
                  <Button variant="secondary" size="sm" onClick={addSample}>
                    <Plus className="h-3.5 w-3.5" />
                    Thêm mẫu
                  </Button>
                </div>

                {samples.map((sample, idx) => (
                  <div key={idx} className="grid gap-2.5 sm:grid-cols-2 rounded-lg border border-line bg-canvas/60 p-3 relative">
                    <textarea
                      rows={2}
                      placeholder="Câu hỏi kiểm thử..."
                      value={sample.question}
                      onChange={(e) => updateSample(idx, 'question', e.target.value)}
                      className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        placeholder="Đáp án chuẩn (ground truth)..."
                        value={sample.ground_truth}
                        onChange={(e) => updateSample(idx, 'ground_truth', e.target.value)}
                        className="flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
                      />
                      {samples.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSample(idx)}
                          className="self-start p-2 text-ink-muted hover:text-danger cursor-pointer"
                          aria-label="Xóa mẫu"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button loading={runningEval} onClick={() => void handleRunEval()}>
                  <Play className="h-4 w-4" />
                  Chạy đánh giá Ragas
                </Button>
              </div>
            </section>

            {/* Evaluation History */}
            <section className="rounded-xl border border-line bg-surface overflow-hidden">
              <div className="border-b border-line px-4 py-3.5 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-ink">Lịch sử đánh giá Ragas</h2>
                <Badge tone="neutral">{evalRuns.length} lần chạy</Badge>
              </div>
              {evalRuns.length === 0 ? (
                <p className="p-6 text-center text-xs text-ink-muted">Chưa có kết quả đánh giá nào được lưu.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-canvas/70 text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5">Cấu hình (Emb / LLM / Store)</th>
                        <th className="px-4 py-2.5">Chỉ số Ragas</th>
                        <th className="px-4 py-2.5">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {evalRuns.map((run) => {
                        const scores = (run.metrics?.scores || run.metrics || {}) as Record<string, unknown>;
                        return (
                          <tr key={run.id}>
                            <td className="px-4 py-3 font-mono text-ink">
                              {run.embedding} · {run.llm} · {run.store}
                              <span className="block text-[10px] text-ink-muted">Judge: {run.judge}</span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                {Object.entries(scores)
                                  .filter(([, v]) => typeof v === 'number')
                                  .map(([k, v]) => (
                                    <Badge key={k} tone="brand" className="font-mono">
                                      {k}: {Number(v).toFixed(3)}
                                    </Badge>
                                  ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-ink-muted">
                              {formatDateTime(run.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        ) : (
          <section className="rounded-xl border border-line bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-ink">Kiểm thử mô hình phân loại cảm xúc</h2>
                <p className="text-xs text-ink-muted">Nhập mỗi câu phản hồi trên một dòng (3 nhãn: tiêu cực, trung tính, tích cực).</p>
              </div>
              <select
                aria-label="Chọn mô hình phân loại"
                value={classifyModel}
                onChange={(e) => setClassifyModel(e.target.value)}
                className="h-9 rounded-lg border border-line bg-canvas px-3 font-mono text-xs text-ink cursor-pointer"
              >
                <option value="phobert">phobert</option>
                <option value="lstm">lstm</option>
              </select>
            </div>

            <textarea
              rows={4}
              value={classifyInput}
              onChange={(e) => setClassifyInput(e.target.value)}
              className="w-full rounded-lg border border-line bg-canvas p-3 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
            />

            <div className="flex justify-end">
              <Button loading={classifying} onClick={() => void handleClassify()}>
                <Sparkles className="h-4 w-4" />
                Phân loại cảm xúc
              </Button>
            </div>

            {classifyResults.length > 0 && (
              <div className="space-y-2 border-t border-line pt-4">
                {classifyResults.map((item, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-canvas/70 px-3.5 py-2.5 text-sm"
                  >
                    <p className="text-ink">{item.text}</p>
                    <Badge
                      tone={
                        item.label.includes('tích cực')
                          ? 'success'
                          : item.label.includes('tiêu cực')
                            ? 'danger'
                            : 'neutral'
                      }
                    >
                      {item.label}
                      {item.confidence != null ? ` (${(item.confidence * 100).toFixed(1)}%)` : ''}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
