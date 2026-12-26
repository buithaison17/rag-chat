import { useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Conversation } from '../../types/api';
import { cn, formatRelativeTime } from '../../lib/utils';
import { Button } from '../common/UI';

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeId?: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  creating?: boolean;
}

export function ConversationSidebar({
  conversations,
  activeId,
  searchQuery,
  onSearchChange,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  creating,
}: ConversationSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startEdit = (conv: Conversation) => {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitEdit = async (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      await onRename(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <div className="flex h-full flex-col bg-surface border-r border-line">
      <div className="p-3.5 space-y-2.5 border-b border-line">
        <Button onClick={onCreate} loading={creating} className="w-full" size="md">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Cuộc trò chuyện mới
        </Button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm lịch sử hỏi đáp..."
            aria-label="Tìm cuộc trò chuyện"
            className="h-9 w-full rounded-xl border border-line bg-canvas pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20 transition-all"
          />
        </div>
      </div>

      <div className="flex items-center justify-between px-4 pt-3 pb-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
          Gần đây
        </span>
        <span className="font-mono text-[10px] text-ink-muted tabular-nums">
          {conversations.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
        {conversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <MessageSquare className="h-5 w-5 text-ink-muted/50 mb-2" aria-hidden="true" />
            <p className="text-xs text-ink-muted">
              {searchQuery ? 'Không có kết quả phù hợp.' : 'Bắt đầu cuộc trò chuyện đầu tiên.'}
            </p>
          </div>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeId;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                className={cn(
                  'group relative flex items-center gap-2 rounded-xl px-2.5 py-2.5 transition-all duration-150',
                  isActive
                    ? 'bg-brand-soft text-brand shadow-[inset_0_0_0_1px_rgba(37,99,235,0.16)]'
                    : 'hover:bg-surface-muted/80 text-ink',
                )}
              >
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1">
                    <input
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitEdit(conv.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="h-7 flex-1 min-w-0 rounded-lg border border-brand bg-surface px-2 text-xs text-ink focus:outline-none"
                      aria-label="Đổi tên cuộc trò chuyện"
                    />
                    <button
                      type="button"
                      onClick={() => void commitEdit(conv.id)}
                      className="p-1 text-success hover:bg-surface rounded-md cursor-pointer"
                      aria-label="Lưu tên mới"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 text-ink-muted hover:bg-surface rounded-md cursor-pointer"
                      aria-label="Hủy đổi tên"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelect(conv.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                    >
                      <p className="truncate text-[13px] font-medium leading-snug">{conv.title}</p>
                      <p className="mt-1 flex items-center gap-1.5 text-[10px] text-ink-muted">
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px]">
                          {conv.default_llm}
                        </span>
                        <span>{formatRelativeTime(conv.updated_at)}</span>
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startEdit(conv)}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                        aria-label={`Đổi tên ${conv.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(conv.id)}
                        className="p-1.5 rounded-lg text-ink-muted hover:text-danger hover:bg-surface cursor-pointer"
                        aria-label={`Xóa ${conv.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
