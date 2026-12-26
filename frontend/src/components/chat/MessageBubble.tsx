import { useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileSearch,
  FileText,
  Send,
  ThumbsDown,
  ThumbsUp,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../../lib/api';
import { cn } from '../../lib/utils';
import type { FeedbackItem, Message } from '../../types/api';
import { Badge, Button } from '../common/UI';
import { MarkdownContent } from './MarkdownContent';

interface MessageBubbleProps {
  message: Message;
  isSelectedForSources: boolean;
  onInspectSources: (message: Message, highlightIndex?: number) => void;
}

export function MessageBubble({
  message,
  isSelectedForSources,
  onInspectSources,
}: MessageBubbleProps) {
  const [stepsOpen, setStepsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [pendingRating, setPendingRating] = useState<'like' | 'dislike' | null>(null);
  const [note, setNote] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);
  const [submittedFb, setSubmittedFb] = useState<FeedbackItem | null>(null);

  const isUser = message.role === 'user';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Không thể sao chép nội dung');
    }
  };

  const handleQuickRating = async (rating: 'like' | 'dislike') => {
    setPendingRating(rating);
    if (rating === 'dislike') {
      setFeedbackOpen(true);
      return;
    }
    setSubmittingFb(true);
    try {
      const { data } = await api.post<FeedbackItem>(`/api/messages/${message.id}/feedback`, {
        rating: 'like',
        note: '',
      });
      setSubmittedFb(data);
      setFeedbackOpen(false);
      toast.success('Đã ghi nhận phản hồi tích cực');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi phản hồi'));
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleSubmitNoteFeedback = async () => {
    if (!pendingRating) return;
    setSubmittingFb(true);
    try {
      const { data } = await api.post<FeedbackItem>(`/api/messages/${message.id}/feedback`, {
        rating: pendingRating,
        note: note.trim(),
      });
      setSubmittedFb(data);
      setFeedbackOpen(false);
      setNote('');
      toast.success('Đã lưu phản hồi kèm ghi chú');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể gửi phản hồi'));
    } finally {
      setSubmittingFb(false);
    }
  };

  if (isUser) {
    return (
      <div className="flex justify-end items-start gap-3 animate-fade-up">
        <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-brand px-4 py-3 text-sm text-white shadow-xs leading-relaxed">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted">
          <UserIcon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <article className="flex items-start gap-3 animate-fade-up">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand border border-brand/20">
        <Bot className="h-4 w-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {/* Header Metadata Row */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-display font-semibold text-ink mr-1">RAG Assistant</span>
          {message.llm && (
            <span className="rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
              {message.llm}
            </span>
          )}
          {message.embedding && (
            <span className="rounded-md bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
              {message.embedding}
            </span>
          )}
          {message.hybrid && <Badge tone="cyan" className="text-[10px] py-0">Hybrid</Badge>}
          {message.use_agent && <Badge tone="brand" className="text-[10px] py-0">Agent</Badge>}
          {message.latency_ms != null && (
            <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-ink-muted tabular-nums">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {(message.latency_ms / 1000).toFixed(2)}s
            </span>
          )}
        </div>

        {/* Agent Steps Accordion */}
        {message.use_agent && message.agent_steps && message.agent_steps.length > 0 && (
          <div className="rounded-xl border border-line bg-surface overflow-hidden">
            <button
              type="button"
              onClick={() => setStepsOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2 text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-muted/50 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-cyan-accent" aria-hidden="true" />
                Agent đã thực hiện {message.agent_steps.length} bước tra cứu
              </span>
              {stepsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {stepsOpen && (
              <ol className="border-t border-line bg-canvas/50 px-3.5 py-2.5 space-y-1.5 font-mono text-[11px] text-ink-muted">
                {message.agent_steps.map((step, idx) => (
                  <li key={`${step.tool}-${idx}`} className="flex items-start gap-2">
                    <span className="text-brand font-semibold">{idx + 1}.</span>
                    <span className="text-ink font-medium">{step.tool}</span>
                    {step.input && <span className="truncate text-ink-muted">"{step.input}"</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Answer Content Card */}
        <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <MarkdownContent content={message.content} />

          {/* Sources Chips */}
          {message.sources && message.sources.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Nguồn đối chiếu ({message.sources.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {message.sources.map((src) => (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => onInspectSources(message, src.source_index)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink hover:border-brand hover:bg-brand-soft/40 hover:text-brand transition-all cursor-pointer"
                    title={`Xem đoạn trích [${src.source_index}] từ ${src.document_name}`}
                  >
                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-brand-soft px-1 text-[10px] font-bold text-brand">
                      {src.source_index}
                    </span>
                    <FileText className="h-3 w-3 shrink-0 text-ink-muted" aria-hidden="true" />
                    <span className="max-w-[150px] truncate">{src.document_name}</span>
                    {src.page != null && <span className="text-ink-muted">tr.{src.page}</span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Action Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            {message.sources && message.sources.length > 0 && (
              <button
                type="button"
                onClick={() => onInspectSources(message)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                  isSelectedForSources
                    ? 'bg-brand-soft text-brand'
                    : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                )}
              >
                <FileSearch className="h-3.5 w-3.5" />
                Mở bảng trích dẫn
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
              aria-label="Sao chép câu trả lời"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Đã chép' : 'Sao chép'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={submittingFb}
              onClick={() => void handleQuickRating('like')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                submittedFb?.rating === 'like'
                  ? 'bg-emerald-500/15 text-success'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
              )}
              aria-label="Đánh giá hữu ích"
            >
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={submittingFb}
              onClick={() => void handleQuickRating('dislike')}
              className={cn(
                'inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                submittedFb?.rating === 'dislike'
                  ? 'bg-red-500/15 text-danger'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
              )}
              aria-label="Báo câu trả lời chưa chính xác"
            >
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>

            {submittedFb?.sentiment && (
              <Badge tone="neutral" className="text-[10px]">
                {submittedFb.sentiment}
              </Badge>
            )}
          </div>
        </div>

        {/* Feedback note popover */}
        {feedbackOpen && (
          <div className="rounded-xl border border-line bg-surface p-3.5 space-y-2.5 shadow-xs animate-fade-up">
            <label htmlFor={`fb-${message.id}`} className="block text-xs font-semibold text-ink">
              Góp ý cải thiện câu trả lời
            </label>
            <textarea
              id={`fb-${message.id}`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Thiếu công thức mục 1.2, chưa trích đúng trang..."
              className="w-full rounded-xl border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setFeedbackOpen(false)}>
                Hủy
              </Button>
              <Button size="sm" loading={submittingFb} onClick={() => void handleSubmitNoteFeedback()}>
                <Send className="h-3 w-3" />
                Gửi góp ý
              </Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
