import { BookMarked, Copy, FileText, X } from 'lucide-react';
import { toast } from 'sonner';
import type { Message } from '../../types/api';
import { cn } from '../../lib/utils';

interface CitationPanelProps {
  message: Message | null;
  highlightedIndex?: number;
  onClose: () => void;
}

export function CitationPanel({ message, highlightedIndex, onClose }: CitationPanelProps) {
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Đã sao chép đoạn trích dẫn');
    } catch {
      toast.error('Không thể sao chép');
    }
  };

  return (
    <div className="flex h-full flex-col border-l border-line bg-surface">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-4">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft text-brand shrink-0">
            <BookMarked className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-semibold text-ink">Nguồn trích dẫn</h2>
            {message && (
              <p className="font-mono text-[10px] text-ink-muted">
                {message.sources.length} đoạn ngữ cảnh
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
          aria-label="Đóng bảng nguồn trích dẫn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {!message ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-canvas text-ink-muted">
            <BookMarked className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="font-display text-sm font-semibold text-ink">Chưa chọn câu trả lời</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Bấm vào thẻ nguồn <span className="font-mono font-semibold text-brand">[1]</span> dưới bất kỳ
            câu trả lời nào để đối chiếu đoạn tài liệu gốc tại đây.
          </p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
          {message.sources.length === 0 ? (
            <p className="py-10 text-center text-xs text-ink-muted">
              Câu trả lời này không đính kèm nguồn trích dẫn.
            </p>
          ) : (
            message.sources.map((src) => {
              const highlighted = highlightedIndex === src.source_index;
              return (
                <article
                  key={src.id}
                  className={cn(
                    'rounded-xl border p-3.5 transition-all space-y-2.5',
                    highlighted
                      ? 'border-brand bg-brand-soft/60 ring-2 ring-brand/15'
                      : 'border-line bg-canvas/70 hover:border-line-strong',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-brand px-1.5 font-mono text-[11px] font-bold text-white">
                        {src.source_index}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-ink flex items-center gap-1">
                          <FileText className="h-3 w-3 shrink-0 text-brand" aria-hidden="true" />
                          <span className="truncate">{src.document_name}</span>
                        </p>
                        <p className="font-mono text-[10px] text-ink-muted">
                          {src.page != null ? `Trang ${src.page}` : 'Toàn văn'} · {src.content.length} ký tự
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(src.content)}
                      className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface transition-colors cursor-pointer"
                      aria-label="Sao chép đoạn trích"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed text-ink-muted whitespace-pre-wrap break-words border-t border-line/70 pt-2">
                    {src.content}
                  </p>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
