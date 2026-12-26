import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BookMarked,
  Bot,
  Loader2,
  PanelLeft,
  Send,
  SlidersHorizontal,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { CitationPanel } from '../components/chat/CitationPanel';
import { ConversationSidebar } from '../components/chat/ConversationSidebar';
import { MarkdownContent } from '../components/chat/MarkdownContent';
import { MessageBubble } from '../components/chat/MessageBubble';
import { Button } from '../components/common/UI';
import { api, getApiErrorMessage, getStoredToken } from '../lib/api';
import type {
  ChatAskResponse,
  Conversation,
  ConversationDetail,
  Message,
  MessageSource,
  ModelsResponse,
} from '../types/api';

const SUGGESTED_PROMPTS = [
  'Kiến trúc hệ thống RAG gồm những tầng nào?',
  'Quy ước đặt tên nhánh và cấu trúc thư mục dự án là gì?',
  'Tóm tắt nội dung chính về lôgích mệnh đề, tập hợp và đại số Boole',
  'Các tài liệu hiện có trong hệ thống gồm những file nào?',
];

interface StreamDraft {
  userQuestion: string;
  answer: string;
  sources: MessageSource[];
  started: boolean;
}

export function ChatPage() {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [creatingConv, setCreatingConv] = useState(false);
  const [streamDraft, setStreamDraft] = useState<StreamDraft | null>(null);

  // Model & RAG parameters
  const [llm, setLlm] = useState('gemini');
  const [embedding, setEmbedding] = useState('gemini');
  const [store, setStore] = useState('chroma');
  const [topK, setTopK] = useState(6);
  const [hybrid, setHybrid] = useState(true);
  const [useAgent, setUseAgent] = useState(false);

  // Responsive panels
  const [showLeftMobile, setShowLeftMobile] = useState(false);
  const [showCitations, setShowCitations] = useState(false);
  const [selectedSourceMsg, setSelectedSourceMsg] = useState<Message | null>(null);
  const [highlightedCitation, setHighlightedCitation] = useState<number | undefined>();

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const { data: models } = useQuery({
    queryKey: ['models'],
    queryFn: async () => (await api.get<ModelsResponse>('/api/models')).data,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (models?.defaults) {
      setLlm((prev) => prev || models.defaults.llm);
      setEmbedding((prev) => prev || models.defaults.embedding);
      setStore((prev) => prev || models.defaults.store);
    }
  }, [models]);

  const { data: conversations = [] } = useQuery({
    queryKey: ['conversations', searchQuery],
    queryFn: async () =>
      (
        await api.get<Conversation[]>('/api/conversations', {
          params: searchQuery.trim() ? { q: searchQuery.trim() } : undefined,
        })
      ).data,
  });

  const { data: activeConversation, isLoading: loadingDetail } = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: async () => (await api.get<ConversationDetail>(`/api/conversations/${conversationId}`)).data,
    enabled: Boolean(conversationId),
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages?.length, streamDraft?.answer, sending]);

  useEffect(() => {
    setSelectedSourceMsg(null);
    setHighlightedCitation(undefined);
    setStreamDraft(null);
  }, [conversationId]);

  const handleCreateConversation = async () => {
    setCreatingConv(true);
    try {
      const { data } = await api.post<Conversation>('/api/conversations', {
        default_llm: llm,
        default_embedding: embedding,
        default_store: store,
      });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      navigate(`/chat/${data.id}`);
      setShowLeftMobile(false);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể tạo cuộc trò chuyện'));
    } finally {
      setCreatingConv(false);
    }
  };

  const handleRenameConversation = async (id: string, title: string) => {
    try {
      await api.patch(`/api/conversations/${id}`, { title });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (id === conversationId) {
        await queryClient.invalidateQueries({ queryKey: ['conversation', id] });
      }
      toast.success('Đã đổi tên cuộc trò chuyện');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể đổi tên'));
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await api.delete(`/api/conversations/${id}`);
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (id === conversationId) {
        navigate('/chat', { replace: true });
      }
      toast.success('Đã xóa cuộc trò chuyện');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể xóa cuộc trò chuyện'));
    }
  };

  const handleStreamAsk = async (targetId: string, q: string) => {
    setStreamDraft({ userQuestion: q, answer: '', sources: [], started: false });

    const token = getStoredToken();
    const baseUrl = import.meta.env.VITE_API_BASE_URL || '';
    const resp = await fetch(`${baseUrl}/api/conversations/${targetId}/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        question: q,
        llm,
        embedding,
        store,
        top_k: topK,
        hybrid,
        use_agent: false,
      }),
    });

    if (!resp.ok || !resp.body) {
      let detail = `Lỗi HTTP ${resp.status}`;
      try {
        const errJson = (await resp.json()) as { detail?: string };
        if (errJson.detail) detail = errJson.detail;
      } catch {
        // ignore
      }
      throw new Error(detail);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let finalAssistantMsg: Message | null = null;
    let pendingChars = '';
    let streamFinished = false;

    // Nhả chữ mượt từng cụm nhỏ thay vì hiện cả đoạn lớn cùng lúc khi Gemini trả chunk dài
    const drainTimer = window.setInterval(() => {
      if (!pendingChars) return;
      const step = streamFinished
        ? Math.max(8, Math.ceil(pendingChars.length / 6))
        : Math.max(2, Math.min(12, Math.ceil(pendingChars.length / 18)));
      const slice = pendingChars.slice(0, step);
      pendingChars = pendingChars.slice(step);
      setStreamDraft((prev) =>
        prev ? { ...prev, started: true, answer: prev.answer + slice } : prev,
      );
    }, 18);

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const rawBlock of parts) {
          const dataLine = rawBlock
            .split('\n')
            .find((ln) => ln.startsWith('data:'));
          if (!dataLine) continue;

          let ev: Record<string, unknown>;
          try {
            ev = JSON.parse(dataLine.slice(5).trim()) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (ev.type === 'sources') {
            const rawSources = (ev.sources as Array<Record<string, unknown>>) || [];
            const mapped: MessageSource[] = rawSources.map((s, idx) => ({
              id: `stream-src-${idx}`,
              source_index: Number(s.index ?? idx + 1),
              document_name: String(s.source ?? 'unknown'),
              page: s.page != null ? Number(s.page) : null,
              content: String(s.content ?? ''),
            }));
            setStreamDraft((prev) => (prev ? { ...prev, sources: mapped } : prev));
          } else if (ev.type === 'token') {
            const delta = String(ev.content ?? '');
            if (delta) {
              pendingChars += delta;
            }
          } else if (ev.type === 'error') {
            throw new Error(String(ev.detail || 'Lỗi khi stream câu trả lời'));
          } else if (ev.type === 'done' && ev.assistant_message) {
            finalAssistantMsg = ev.assistant_message as Message;
          }
        }
      }

      streamFinished = true;
      // Đợi xả hết phần chữ còn lại trong hàng đợi (tối đa ~400ms) để kết thúc mượt
      const waitStart = Date.now();
      while (pendingChars.length > 0 && Date.now() - waitStart < 600) {
        await new Promise((r) => window.setTimeout(r, 25));
      }
    } finally {
      window.clearInterval(drainTimer);
    }

    setStreamDraft(null);
    await queryClient.invalidateQueries({ queryKey: ['conversation', targetId] });
    await queryClient.invalidateQueries({ queryKey: ['conversations'] });

    if (finalAssistantMsg && finalAssistantMsg.sources?.length > 0) {
      setSelectedSourceMsg(finalAssistantMsg);
    }
  };

  const handleSend = async (customQuestion?: string) => {
    const q = (customQuestion ?? question).trim();
    if (!q || sending) return;

    setSending(true);
    setQuestion('');

    try {
      let targetId = conversationId;
      if (!targetId) {
        const { data: created } = await api.post<Conversation>('/api/conversations', {
          default_llm: llm,
          default_embedding: embedding,
          default_store: store,
        });
        targetId = created.id;
        navigate(`/chat/${targetId}`, { replace: true });
      }

      if (!useAgent) {
        await handleStreamAsk(targetId, q);
      } else {
        const { data } = await api.post<ChatAskResponse>(`/api/conversations/${targetId}/chat`, {
          question: q,
          llm,
          embedding,
          store,
          top_k: topK,
          hybrid,
          use_agent: true,
        });

        await queryClient.invalidateQueries({ queryKey: ['conversation', targetId] });
        await queryClient.invalidateQueries({ queryKey: ['conversations'] });

        if (data.assistant_message.sources?.length > 0) {
          setSelectedSourceMsg(data.assistant_message);
        }
      }
    } catch (err) {
      setStreamDraft(null);
      setQuestion(q);
      toast.error(getApiErrorMessage(err, 'Không thể nhận câu trả lời từ AI'));
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleInspectSources = (msg: Message, highlightIdx?: number) => {
    setSelectedSourceMsg(msg);
    setHighlightedCitation(highlightIdx);
    setShowCitations(true);
  };

  const messages = activeConversation?.messages ?? [];

  return (
    <div className="flex h-full w-full overflow-hidden">
      {/* Desktop Conversation Sidebar */}
      <div className="hidden md:block w-68 shrink-0 h-full">
        <ConversationSidebar
          conversations={conversations}
          activeId={conversationId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={(id) => navigate(`/chat/${id}`)}
          onCreate={() => void handleCreateConversation()}
          onRename={handleRenameConversation}
          onDelete={handleDeleteConversation}
          creating={creatingConv}
        />
      </div>

      {/* Mobile Conversation Drawer */}
      {showLeftMobile && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setShowLeftMobile(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[82vw] h-full">
            <ConversationSidebar
              conversations={conversations}
              activeId={conversationId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSelect={(id) => {
                navigate(`/chat/${id}`);
                setShowLeftMobile(false);
              }}
              onCreate={() => void handleCreateConversation()}
              onRename={handleRenameConversation}
              onDelete={handleDeleteConversation}
              creating={creatingConv}
            />
          </div>
        </div>
      )}

      {/* Center Chat Workspace */}
      <div className="flex min-w-0 flex-1 flex-col h-full bg-canvas">
        {/* Model & RAG Config Topbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLeftMobile(true)}
              className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-surface-muted cursor-pointer"
              aria-label="Mở danh sách hội thoại"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              <SlidersHorizontal className="h-3.5 w-3.5 text-brand hidden sm:block" aria-hidden="true" />
              <select
                aria-label="Chọn mô hình LLM"
                value={llm}
                onChange={(e) => setLlm(e.target.value)}
                className="h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
              >
                {(models?.llms ?? ['gemini', 'llama3', 'mistral']).map((item) => (
                  <option key={item} value={item}>
                    LLM: {item}
                  </option>
                ))}
              </select>

              <select
                aria-label="Chọn mô hình Embedding"
                value={embedding}
                onChange={(e) => setEmbedding(e.target.value)}
                className="h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
              >
                {(models?.embeddings ?? ['gemini', 'bge-m3', 'ada-002', 'phobert']).map((item) => (
                  <option key={item} value={item}>
                    Emb: {item}
                  </option>
                ))}
              </select>

              <select
                aria-label="Chọn Vector Store"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                className="hidden sm:block h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
              >
                {(models?.stores ?? ['chroma', 'faiss']).map((item) => (
                  <option key={item} value={item}>
                    DB: {item}
                  </option>
                ))}
              </select>

              <select
                aria-label="Số đoạn ngữ cảnh top_k"
                value={topK}
                onChange={(e) => setTopK(Number(e.target.value))}
                className="hidden xl:block h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink focus:border-brand focus:outline-none cursor-pointer"
              >
                {[4, 6, 8, 10, 12].map((k) => (
                  <option key={k} value={k}>
                    top_k={k}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setHybrid((v) => !v)}
                className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  hybrid
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                    : 'border-line bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                Hybrid
              </button>
              <button
                type="button"
                onClick={() => setUseAgent((v) => !v)}
                className={`inline-flex items-center gap-1 h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  useAgent
                    ? 'border-brand/40 bg-brand-soft text-brand'
                    : 'border-line bg-canvas text-ink-muted hover:text-ink'
                }`}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Agent
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowCitations((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              showCitations
                ? 'border-brand/40 bg-brand-soft text-brand'
                : 'border-line bg-canvas text-ink-muted hover:text-ink'
            }`}
            aria-label="Bật tắt bảng nguồn trích dẫn"
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Nguồn trích dẫn</span>
          </button>
        </div>

        {/* Messages Scroll Area */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-3xl space-y-6">
            {loadingDetail ? (
              <div className="flex items-center justify-center py-16 text-sm text-ink-muted gap-2">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                Đang tải lịch sử cuộc trò chuyện...
              </div>
            ) : messages.length === 0 && !streamDraft ? (
              <div className="py-10 text-center space-y-6">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-soft text-brand">
                  <Bot className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-xl font-bold tracking-tight text-ink">
                    Bắt đầu hỏi đáp tài liệu nội bộ
                  </h1>
                  <p className="mx-auto max-w-lg text-sm text-ink-muted">
                    Hệ thống tự động ghi nhớ lịch sử hội thoại, truyền câu trả lời theo thời gian thực (Streaming)
                    và đính kèm trích dẫn nguồn từ kho tài liệu.
                  </p>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 text-left max-w-2xl mx-auto">
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void handleSend(prompt)}
                      className="rounded-xl border border-line bg-surface p-3.5 text-xs font-medium text-ink hover:border-brand/50 hover:bg-brand-soft/40 transition-colors cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    isSelectedForSources={selectedSourceMsg?.id === msg.id}
                    onInspectSources={handleInspectSources}
                  />
                ))}

                {/* Live Streaming Draft */}
                {streamDraft && (
                  <div className="space-y-6">
                    <div className="flex justify-end gap-3">
                      <div className="max-w-[82%] rounded-2xl rounded-tr-sm border border-brand/20 bg-brand-soft px-4 py-3 text-sm text-ink leading-relaxed">
                        <p className="whitespace-pre-wrap break-words">{streamDraft.userQuestion}</p>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted">
                        <UserIcon className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
                        {streamDraft.started ? (
                          <Bot className="h-4 w-4" />
                        ) : (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-line bg-surface px-4 py-3.5 shadow-2xs">
                        {streamDraft.answer ? (
                          <MarkdownContent content={streamDraft.answer} streaming />
                        ) : (
                          <p className="text-xs text-ink-muted">Đang truy xuất ngữ cảnh và khởi tạo câu trả lời...</p>
                        )}

                        {streamDraft.sources.length > 0 && (
                          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                            <span className="text-[11px] font-medium text-ink-muted mr-1">Nguồn:</span>
                            {streamDraft.sources.map((src) => (
                              <span
                                key={src.id}
                                className="inline-flex items-center gap-1 rounded-md border border-line bg-canvas px-2 py-0.5 font-mono text-[11px] text-ink"
                              >
                                <span className="font-semibold text-brand">[{src.source_index}]</span>
                                <span className="max-w-[160px] truncate">{src.document_name}</span>
                                {src.page ? <span className="text-ink-muted">tr.{src.page}</span> : null}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {sending && useAgent && (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                    <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-ink-muted">
                      Agent đang phân tích câu hỏi và tra cứu tài liệu nhiều bước...
                    </div>
                  </div>
                )}
              </>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer */}
        <div className="shrink-0 border-t border-line bg-surface px-4 py-3 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-end gap-2 rounded-xl border border-line bg-canvas p-2 focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/20 transition-all">
              <textarea
                rows={1}
                maxLength={2000}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Đặt câu hỏi về tài liệu nội bộ... (Enter để gửi, Shift+Enter xuống dòng)"
                aria-label="Nhập câu hỏi"
                disabled={sending}
                className="max-h-36 min-h-[38px] flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none"
              />
              <Button
                type="button"
                size="sm"
                loading={sending}
                disabled={!question.trim()}
                onClick={() => void handleSend()}
                className="h-9 px-3.5 shrink-0"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                Gửi
              </Button>
            </div>
            <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-ink-muted">
              <span>AI ghi nhớ ngữ cảnh các lượt nhắn trước · Trả lời Streaming theo thời gian thực.</span>
              <span className="font-mono">{question.length}/2000</span>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Right Citation Panel */}
      {showCitations && (
        <div className="hidden xl:block w-80 shrink-0 h-full">
          <CitationPanel
            message={selectedSourceMsg}
            highlightedIndex={highlightedCitation}
            onClose={() => setShowCitations(false)}
          />
        </div>
      )}

      {/* Mobile / Tablet Citation Drawer */}
      {showCitations && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setShowCitations(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-88 max-w-[90vw] h-full">
            <CitationPanel
              message={selectedSourceMsg}
              highlightedIndex={highlightedCitation}
              onClose={() => setShowCitations(false)}
            />
          </div>
        </div>
      )}

      {showLeftMobile && (
        <button
          type="button"
          onClick={() => setShowLeftMobile(false)}
          className="fixed right-4 top-4 z-50 md:hidden flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink shadow-md cursor-pointer"
          aria-label="Đóng danh sách hội thoại"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
