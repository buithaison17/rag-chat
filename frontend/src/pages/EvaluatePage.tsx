import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card } from '../components/common/UI';
import { api, getApiErrorMessage } from '../lib/api';
import { cn, formatDateTime } from '../lib/utils';
import type { ClassifyResultItem, EvaluateSample, EvaluationRun, ModelsResponse } from '../types/api';

export function EvaluatePage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'ragas' | 'classify'>('ragas');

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

  const latestEval = evalRuns[0];
  const latestScores = Object.entries(
    ((latestEval?.metrics?.scores || latestEval?.metrics || {}) as Record<string, unknown>),
  ).filter(([, v]) => typeof v === 'number' && Number(v) <= 1.001) as Array<[string, number]>;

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
      <div className="mx-auto max-w-6xl space-y-6 animate-fade-up">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
              Đánh giá Ragas & Phân loại cảm xúc
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Đo lường định lượng chất lượng truy xuất/sinh câu trả lời và kiểm thử mô hình NLP tiếng Việt.
            </p>
          </div>

          <div className="inline-flex items-center rounded-xl border border-line bg-surface p-1">
            <button
              type="button"
              onClick={() => setActiveTab('ragas')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                activeTab === 'ragas' ? 'bg-brand text-white shadow-2xs' : 'text-ink-muted hover:text-ink',
              )}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              Ragas Benchmark
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('classify')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer',
                activeTab === 'classify' ? 'bg-brand text-white shadow-2xs' : 'text-ink-muted hover:text-ink',
              )}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Phân loại cảm xúc
            </button>
          </div>
        </div>

        {activeTab === 'ragas' ? (
          <div className="space-y-6">
            {/* Latest Ragas Score Cards */}
            {latestScores.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {latestScores.map(([metric, val]) => {
                  const pct = Math.min(100, Math.max(0, Math.round(val * 100)));
                  return (
                    <Card key={metric} className="p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[11px] font-medium text-ink-muted">
                          {metric}
                        </span>
                        <span className="font-mono text-sm font-bold text-brand tabular-nums">
                          {val.toFixed(3)}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full bg-brand transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Config + Testset Form */}
            <Card className="p-6 space-y-5">
              <div className="grid gap-3 sm:grid-cols-4">
                {[
                  {
                    label: 'Embedding',
                    value: embedding,
                    setter: setEmbedding,
                    opts: models?.embeddings ?? ['gemini', 'bge-m3', 'ada-002', 'phobert'],
                  },
                  {
                    label: 'LLM trả lời',
                    value: llm,
                    setter: setLlm,
                    opts: models?.llms ?? ['gemini', 'llama3', 'mistral'],
                  },
                  {
                    label: 'Vector Store',
                    value: store,
                    setter: setStore,
                    opts: models?.stores ?? ['chroma', 'faiss'],
                  },
                  {
                    label: 'LLM Judge',
                    value: judge,
                    setter: setJudge,
                    opts: models?.llms ?? ['gemini', 'llama3', 'mistral'],
                  },
                ].map((cfg) => (
                  <div key={cfg.label} className="space-y-1.5">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      {cfg.label}
                    </label>
                    <select
                      value={cfg.value}
                      onChange={(e) => cfg.setter(e.target.value)}
                      className="h-9 w-full rounded-xl border border-line bg-canvas px-2.5 font-mono text-xs text-ink cursor-pointer"
                    >
                      {cfg.opts.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-ink">
                    Tập mẫu kiểm thử ({samples.length})
                  </h2>
                  <Button variant="secondary" size="sm" onClick={addSample}>
                    <Plus className="h-3.5 w-3.5" />
                    Thêm mẫu
                  </Button>
                </div>

                {samples.map((sample, idx) => (
                  <div
                    key={idx}
                    className="grid gap-3 sm:grid-cols-2 rounded-xl border border-line bg-canvas/70 p-3.5"
                  >
                    <textarea
                      rows={2}
                      placeholder="Câu hỏi kiểm thử..."
                      value={sample.question}
                      onChange={(e) => updateSample(idx, 'question', e.target.value)}
                      className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        placeholder="Đáp án chuẩn (ground truth)..."
                        value={sample.ground_truth}
                        onChange={(e) => updateSample(idx, 'ground_truth', e.target.value)}
                        className="flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
                      />
                      {samples.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSample(idx)}
                          className="self-start p-2 rounded-lg text-ink-muted hover:text-danger hover:bg-surface cursor-pointer"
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
            </Card>

            {/* Evaluation History */}
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5 flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold text-ink">Lịch sử đánh giá Ragas</h2>
                <Badge tone="neutral">{evalRuns.length} lần chạy</Badge>
              </div>
              {evalRuns.length === 0 ? (
                <p className="p-8 text-center text-xs text-ink-muted">Chưa có kết quả đánh giá nào được lưu.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <tr>
                        <th className="px-4 py-2.5">Cấu hình</th>
                        <th className="px-4 py-2.5">Chỉ số Ragas</th>
                        <th className="px-4 py-2.5">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {evalRuns.map((run) => {
                        const scores = (run.metrics?.scores || run.metrics || {}) as Record<string, unknown>;
                        return (
                          <tr key={run.id} className="hover:bg-surface-muted/40 transition-colors">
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
                            <td className="px-4 py-3 font-mono text-ink-muted tabular-nums">
                              {formatDateTime(run.created_at)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        ) : (
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  Kiểm thử mô hình phân loại cảm xúc tiếng Việt
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Mỗi dòng tương ứng một câu phản hồi (3 nhãn: tiêu cực, trung tính, tích cực).
                </p>
              </div>
              <select
                aria-label="Chọn mô hình phân loại"
                value={classifyModel}
                onChange={(e) => setClassifyModel(e.target.value)}
                className="h-9 rounded-xl border border-line bg-canvas px-3 font-mono text-xs text-ink cursor-pointer"
              >
                <option value="phobert">phobert (vinai/phobert-base)</option>
                <option value="lstm">lstm (baseline)</option>
              </select>
            </div>

            <textarea
              rows={4}
              value={classifyInput}
              onChange={(e) => setClassifyInput(e.target.value)}
              className="w-full rounded-xl border border-line bg-canvas p-3.5 text-sm text-ink focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />

            <div className="flex justify-end">
              <Button loading={classifying} onClick={() => void handleClassify()}>
                <Sparkles className="h-4 w-4" />
                Phân loại cảm xúc
              </Button>
            </div>

            {classifyResults.length > 0 && (
              <div className="space-y-2.5 border-t border-line pt-4">
                {classifyResults.map((item, i) => (
                  <div
                    key={i}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/70 px-4 py-3 text-sm"
                  >
                    <p className="text-ink flex-1 min-w-[200px]">{item.text}</p>
                    <div className="flex items-center gap-2.5">
                      {item.confidence != null && (
                        <div className="w-24 h-1.5 rounded-full bg-surface-muted overflow-hidden hidden sm:block">
                          <div
                            className="h-full bg-brand rounded-full"
                            style={{ width: `${Math.round(item.confidence * 100)}%` }}
                          />
                        </div>
                      )}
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
                        {item.confidence != null ? ` · ${(item.confidence * 100).toFixed(1)}%` : ''}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
