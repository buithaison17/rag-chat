import { useState } from 'react';
import {
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  FileSearch,
  Send,
  ThumbsDown,
  ThumbsUp,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { api, getApiErrorMessage } from '../../lib/api';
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
      <div className="flex justify-end gap-3">
        <div className="max-w-[82%] rounded-2xl rounded-tr-sm border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-ink leading-relaxed">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted">
          <UserIcon className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
        <Bot className="h-4 w-4" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        {/* Agent Steps Accordion */}
        {message.use_agent && message.agent_steps && message.agent_steps.length > 0 && (
          <div className="rounded-lg border border-line bg-surface">
            <button
              type="button"
              onClick={() => setStepsOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Wrench className="h-3.5 w-3.5 text-cyan-accent" aria-hidden="true" />
                Agent đã thực hiện {message.agent_steps.length} bước tra cứu
              </span>
              {stepsOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            {stepsOpen && (
              <ol className="border-t border-line px-3 py-2 space-y-1.5 font-mono text-[11px] text-ink-muted">
                {message.agent_steps.map((step, idx) => (
                  <li key={`${step.tool}-${idx}`} className="flex items-start gap-2">
                    <span className="text-brand font-semibold">{idx + 1}.</span>
                    <span className="text-ink font-medium">{step.tool}</span>
                    {step.input && <span className="truncate text-ink-muted">({step.input})</span>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Answer Content Card */}
        <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3.5 shadow-2xs">
          <MarkdownContent content={message.content} />

          {/* Sources quick pills */}
          {message.sources && message.sources.length > 0 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
              <span className="text-[11px] font-medium text-ink-muted mr-1">Nguồn:</span>
              {message.sources.map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => onInspectSources(message, src.source_index)}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink hover:border-brand hover:text-brand transition-colors cursor-pointer"
                  title={`Xem đoạn trích [${src.source_index}] từ ${src.document_name}`}
                >
                  <span className="font-semibold text-brand">[{src.source_index}]</span>
                  <span className="max-w-[160px] truncate">{src.document_name}</span>
                  {src.page ? <span className="text-ink-muted">tr.{src.page}</span> : null}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer metadata + actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-ink-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            {message.llm && <Badge tone="neutral" className="font-mono text-[10px]">{message.llm}</Badge>}
            {message.embedding && <Badge tone="neutral" className="font-mono text-[10px]">{message.embedding}</Badge>}
            {message.hybrid && <Badge tone="cyan" className="text-[10px]">Hybrid</Badge>}
            {message.use_agent && <Badge tone="brand" className="text-[10px]">Agent</Badge>}
            {message.latency_ms != null && (
              <span className="inline-flex items-center gap-1 font-mono">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {message.latency_ms}ms
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {message.sources && message.sources.length > 0 && (
              <button
                type="button"
                onClick={() => onInspectSources(message)}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  isSelectedForSources
                    ? 'bg-brand-soft text-brand'
                    : 'hover:bg-surface-muted hover:text-ink'
                }`}
              >
                <FileSearch className="h-3.5 w-3.5" />
                Trích dẫn ({message.sources.length})
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1 rounded-md p-1.5 hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
              aria-label="Sao chép câu trả lời"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              disabled={submittingFb}
              onClick={() => void handleQuickRating('like')}
              className={`inline-flex items-center gap-1 rounded-md p-1.5 transition-colors cursor-pointer ${
                submittedFb?.rating === 'like'
                  ? 'bg-emerald-500/15 text-success'
                  : 'hover:bg-surface-muted hover:text-ink'
              }`}
              aria-label="Đánh giá hữu ích"
            >
              <ThumbsUp className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              disabled={submittingFb}
              onClick={() => void handleQuickRating('dislike')}
              className={`inline-flex items-center gap-1 rounded-md p-1.5 transition-colors cursor-pointer ${
                submittedFb?.rating === 'dislike'
                  ? 'bg-red-500/15 text-danger'
                  : 'hover:bg-surface-muted hover:text-ink'
              }`}
              aria-label="Báo câu trả lời chưa chính xác"
            >
              <ThumbsDown className="h-3.5 w-3.5" />
            </button>

            {submittedFb?.sentiment && (
              <Badge tone="neutral" className="text-[10px]">
                Cảm xúc: {submittedFb.sentiment}
              </Badge>
            )}
          </div>
        </div>

        {/* Feedback note box */}
        {feedbackOpen && (
          <div className="rounded-xl border border-line bg-surface p-3 space-y-2">
            <label htmlFor={`fb-${message.id}`} className="block text-xs font-medium text-ink">
              Góp ý cải thiện câu trả lời (tùy chọn)
            </label>
            <textarea
              id={`fb-${message.id}`}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Thiếu số trang trích dẫn, câu trả lời chưa đúng mục 2..."
              className="w-full rounded-lg border border-line bg-canvas px-3 py-2 text-xs text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
            />
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setFeedbackOpen(false)}>
                Hủy
              </Button>
              <Button size="sm" loading={submittingFb} onClick={() => void handleSubmitNoteFeedback()}>
                <Send className="h-3 w-3" />
                Gửi phản hồi
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
