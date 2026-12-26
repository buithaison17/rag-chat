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
  if (!message) {
    return (
      <div className="flex h-full flex-col items-center justify-center border-l border-line bg-surface p-6 text-center">
        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-surface-muted text-ink-muted">
          <BookMarked className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-sm font-medium text-ink">Nguồn trích dẫn</p>
        <p className="mt-1 text-xs text-ink-muted">
          Bấm vào ký hiệu <span className="font-mono text-brand">[1]</span> hoặc nút Trích dẫn trên câu trả lời để xem đoạn tài liệu gốc.
        </p>
      </div>
    );
  }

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
          <BookMarked className="h-4 w-4 text-brand shrink-0" aria-hidden="true" />
          <h2 className="truncate text-sm font-semibold text-ink">
            Nguồn trích dẫn ({message.sources.length})
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted hover:text-ink cursor-pointer"
          aria-label="Đóng bảng nguồn trích dẫn"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {message.sources.length === 0 ? (
          <p className="py-8 text-center text-xs text-ink-muted">
            Câu trả lời này không kèm đoạn trích dẫn nào.
          </p>
        ) : (
          message.sources.map((src) => {
            const highlighted = highlightedIndex === src.source_index;
            return (
              <article
                key={src.id}
                className={cn(
                  'rounded-xl border p-3.5 transition-colors space-y-2',
                  highlighted
                    ? 'border-brand bg-brand-soft/60'
                    : 'border-line bg-canvas/70',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-brand px-1.5 font-mono text-[11px] font-semibold text-white">
                      {src.source_index}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-ink flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                        <span className="truncate">{src.document_name}</span>
                      </p>
                      {src.page != null && (
                        <p className="font-mono text-[10px] text-ink-muted">Trang {src.page}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(src.content)}
                    className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                    aria-label="Sao chép đoạn trích"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-ink-muted whitespace-pre-wrap break-words">
                  {src.content}
                </p>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
