import { useState } from 'react';
import { Check, MessageSquarePlus, Pencil, Search, Trash2, X } from 'lucide-react';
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
      <div className="p-3 space-y-2.5 border-b border-line">
        <Button onClick={onCreate} loading={creating} className="w-full" size="md">
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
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
            placeholder="Tìm cuộc trò chuyện..."
            aria-label="Tìm cuộc trò chuyện"
            className="h-9 w-full rounded-lg border border-line bg-canvas pl-8 pr-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/25"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-ink-muted">
            {searchQuery ? 'Không tìm thấy cuộc trò chuyện nào.' : 'Chưa có cuộc trò chuyện nào.'}
          </p>
        ) : (
          conversations.map((conv) => {
            const isActive = conv.id === activeId;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                className={cn(
                  'group relative flex items-center gap-2 rounded-lg px-2.5 py-2 transition-colors',
                  isActive ? 'bg-brand-soft text-brand' : 'hover:bg-surface-muted text-ink',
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
                      className="h-7 flex-1 min-w-0 rounded border border-brand bg-surface px-2 text-xs text-ink focus:outline-none"
                      aria-label="Đổi tên cuộc trò chuyện"
                    />
                    <button
                      type="button"
                      onClick={() => void commitEdit(conv.id)}
                      className="p-1 text-success hover:bg-surface rounded cursor-pointer"
                      aria-label="Lưu tên mới"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 text-ink-muted hover:bg-surface rounded cursor-pointer"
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
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="truncate text-xs font-medium">{conv.title}</p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted">
                        <span className="font-mono">{conv.default_llm}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(conv.updated_at)}</span>
                      </p>
                    </button>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startEdit(conv)}
                        className="p-1 rounded text-ink-muted hover:text-ink hover:bg-surface cursor-pointer"
                        aria-label={`Đổi tên ${conv.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDelete(conv.id)}
                        className="p-1 rounded text-ink-muted hover:text-danger hover:bg-surface cursor-pointer"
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
