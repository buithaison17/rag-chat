import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  BookMarked,
  Bot,
  Database,
  FileText,
  Loader2,
  PanelLeft,
  Send,
  Sparkles,
  User as UserIcon,
  X,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { CitationPanel } from '../components/chat/CitationPanel';
import { ConversationSidebar } from '../components/chat/ConversationSidebar';
import { MarkdownContent } from '../components/chat/MarkdownContent';
import { MessageBubble } from '../components/chat/MessageBubble';
import { Badge, Button } from '../components/common/UI';
import { api, getApiErrorMessage, getStoredToken } from '../lib/api';
import { cn } from '../lib/utils';
import type {
  ChatAskResponse,
  Conversation,
  ConversationDetail,
  DocumentItem,
  Message,
  MessageSource,
  ModelsResponse,
} from '../types/api';

const STARTER_CARDS = [
  {
    tag: 'Kiến trúc',
    prompt: 'Kiến trúc hệ thống RAG gồm những tầng nào và nhiệm vụ từng tầng?',
  },
  {
    tag: 'Tóm tắt chương',
    prompt: 'MỞ ĐẦU VỀ LÔGÍCH MỆNH ĐỀ, TẬP HỢP ÁNH XẠ VÀ ĐẠI SỐ BOOLE',
  },
  {
    tag: 'Quy ước',
    prompt: 'Quy ước đặt tên nhánh và cấu trúc thư mục dự án là gì?',
  },
  {
    tag: 'Kho tri thức',
    prompt: 'Liệt kê các tài liệu hiện có và nội dung chính của từng tài liệu',
  },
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

  const { data: docs = [] } = useQuery({
    queryKey: ['documents-count'],
    queryFn: async () => (await api.get<DocumentItem[]>('/api/documents', { params: { sync: false } })).data,
    staleTime: 60 * 1000,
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
            if (delta) pendingChars += delta;
          } else if (ev.type === 'error') {
            throw new Error(String(ev.detail || 'Lỗi khi stream câu trả lời'));
          } else if (ev.type === 'done' && ev.assistant_message) {
            finalAssistantMsg = ev.assistant_message as Message;
          }
        }
      }

      streamFinished = true;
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
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowLeftMobile(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[82vw] h-full shadow-2xl">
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

      {/* Center Chat Canvas */}
      <div className="flex min-w-0 flex-1 flex-col h-full bg-canvas">
        {/* Precision Control Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/95 backdrop-blur-sm px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLeftMobile(true)}
              className="md:hidden inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-surface-muted cursor-pointer"
              aria-label="Mở danh sách hội thoại"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            {/* Segmented Mode Toggle: RAG Stream vs Agent */}
            <div className="inline-flex items-center rounded-xl border border-line bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => setUseAgent(false)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                  !useAgent ? 'bg-surface text-ink shadow-2xs' : 'text-ink-muted hover:text-ink',
                )}
              >
                <Zap className="h-3 w-3 text-brand" aria-hidden="true" />
                RAG Stream
              </button>
              <button
                type="button"
                onClick={() => setUseAgent(true)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                  useAgent ? 'bg-surface text-brand shadow-2xs' : 'text-ink-muted hover:text-ink',
                )}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                AI Agent
              </button>
            </div>

            {/* Compact Model Selectors */}
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Chọn mô hình LLM"
                value={llm}
                onChange={(e) => setLlm(e.target.value)}
                className="h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink hover:border-line-strong focus:border-brand focus:outline-none cursor-pointer"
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
                className="h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink hover:border-line-strong focus:border-brand focus:outline-none cursor-pointer"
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
                className="hidden sm:block h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink hover:border-line-strong focus:border-brand focus:outline-none cursor-pointer"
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
                className="hidden xl:block h-8 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink hover:border-line-strong focus:border-brand focus:outline-none cursor-pointer"
              >
                {[4, 6, 8, 10, 12].map((k) => (
                  <option key={k} value={k}>
                    top_k={k}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setHybrid((v) => !v)}
              className={cn(
                'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                hybrid
                  ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300'
                  : 'border-line bg-canvas text-ink-muted hover:text-ink',
              )}
            >
              Hybrid {hybrid ? 'ON' : 'OFF'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCitations((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer',
              showCitations
                ? 'border-brand/40 bg-brand-soft text-brand'
                : 'border-line bg-canvas text-ink-muted hover:text-ink',
            )}
            aria-label="Bật tắt bảng nguồn trích dẫn"
          >
            <BookMarked className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Trích dẫn</span>
            {selectedSourceMsg?.sources?.length ? (
              <span className="rounded-full bg-brand px-1.5 py-0.2 font-mono text-[10px] font-bold text-white">
                {selectedSourceMsg.sources.length}
              </span>
            ) : null}
          </button>
        </header>

        {/* Messages Viewport */}
        <div
          className={cn(
            'flex-1 overflow-y-auto px-4 py-6 sm:px-6',
            messages.length === 0 && !streamDraft && 'bg-dot-grid',
          )}
        >
          <div className="mx-auto max-w-3xl space-y-6">
            {loadingDetail ? (
              <div className="flex items-center justify-center py-20 text-sm text-ink-muted gap-2.5">
                <Loader2 className="h-4 w-4 animate-spin text-brand" />
                Đang tải lịch sử hội thoại...
              </div>
            ) : messages.length === 0 && !streamDraft ? (
              <div className="py-10 sm:py-14 space-y-8 animate-fade-up">
                <div className="text-center space-y-3">
                  <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1 text-xs text-ink-muted shadow-2xs">
                    <Database className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
                    <span className="font-mono font-semibold text-ink">{docs.length}</span>
                    <span>tài liệu nội bộ sẵn sàng tra cứu</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
                    Bạn muốn tra cứu nội dung gì hôm nay?
                  </h1>
                  <p className="mx-auto max-w-lg text-sm text-ink-muted leading-relaxed">
                    Hỏi đáp trực tiếp trên kho tài liệu với trích dẫn trang cụ thể, công thức toán học
                    KaTeX và bộ nhớ ngữ cảnh xuyên suốt cuộc trò chuyện.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 max-w-2xl mx-auto">
                  {STARTER_CARDS.map((card) => (
                    <button
                      key={card.tag}
                      type="button"
                      onClick={() => void handleSend(card.prompt)}
                      className="group flex flex-col justify-between gap-2.5 rounded-2xl border border-line bg-surface p-4 text-left shadow-2xs hover:border-brand/50 hover:shadow-sm transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <div className="flex items-center justify-between w-full">
                        <Badge tone="brand">{card.tag}</Badge>
                        <ArrowUpRight className="h-4 w-4 text-ink-muted/60 group-hover:text-brand group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                      </div>
                      <p className="text-xs font-medium leading-relaxed text-ink line-clamp-2">
                        {card.prompt}
                      </p>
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
                  <div className="space-y-6 animate-fade-up">
                    <div className="flex justify-end items-start gap-3">
                      <div className="max-w-[82%] rounded-2xl rounded-tr-sm bg-brand px-4 py-3 text-sm text-white shadow-xs leading-relaxed">
                        <p className="whitespace-pre-wrap break-words">{streamDraft.userQuestion}</p>
                      </div>
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted">
                        <UserIcon className="h-4 w-4" aria-hidden="true" />
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand border border-brand/20">
                        {streamDraft.started ? (
                          <Bot className="h-4 w-4" />
                        ) : (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-display font-semibold text-ink">RAG Assistant</span>
                          <Badge tone="brand" className="text-[10px] py-0">Streaming</Badge>
                        </div>
                        <div className="rounded-2xl rounded-tl-sm border border-line bg-surface px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
                          {streamDraft.answer ? (
                            <MarkdownContent content={streamDraft.answer} streaming />
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-ink-muted">
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-brand" />
                              Đang truy xuất tài liệu và tổng hợp câu trả lời...
                            </div>
                          )}

                          {streamDraft.sources.length > 0 && (
                            <div className="mt-4 border-t border-line pt-3">
                              <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                                Nguồn đối chiếu ({streamDraft.sources.length})
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {streamDraft.sources.map((src) => (
                                  <span
                                    key={src.id}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink"
                                  >
                                    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded bg-brand-soft px-1 text-[10px] font-bold text-brand">
                                      {src.source_index}
                                    </span>
                                    <FileText className="h-3 w-3 shrink-0 text-ink-muted" />
                                    <span className="max-w-[150px] truncate">{src.document_name}</span>
                                    {src.page != null && <span className="text-ink-muted">tr.{src.page}</span>}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {sending && useAgent && (
                  <div className="flex items-center gap-3">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand border border-brand/20">
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </div>
                    <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-xs text-ink-muted">
                      AI Agent đang phân tích câu hỏi và tra cứu tài liệu nhiều bước...
                    </div>
                  </div>
                )}
              </>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Elevated Floating Composer */}
        <div className="shrink-0 border-t border-line bg-surface/95 backdrop-blur-md px-4 py-3.5 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <div className="rounded-2xl border border-line bg-canvas p-2 shadow-2xs focus-within:border-brand focus-within:bg-surface focus-within:ring-2 focus-within:ring-brand/15 transition-all">
              <div className="flex items-end gap-2">
                <textarea
                  rows={1}
                  maxLength={2000}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Nhập câu hỏi hoặc tiêu đề mục cần tra cứu... (Enter để gửi)"
                  aria-label="Nhập câu hỏi"
                  disabled={sending}
                  className="max-h-40 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm text-ink placeholder:text-ink-muted/65 focus:outline-none"
                />
                <Button
                  type="button"
                  size="md"
                  loading={sending}
                  disabled={!question.trim()}
                  onClick={() => void handleSend()}
                  className="h-10 px-4 shrink-0"
                >
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  Gửi
                </Button>
              </div>
              <div className="mt-1.5 flex items-center justify-between border-t border-line/60 px-2.5 pt-1.5 text-[11px] text-ink-muted">
                <span className="truncate font-mono text-[10px]">
                  {llm} · {embedding} · {useAgent ? 'Agent Multi-step' : 'SSE Stream'} · Nhớ ngữ cảnh
                </span>
                <span className="font-mono text-[10px] tabular-nums">{question.length}/2000</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Desktop Citation Inspector */}
      {showCitations && (
        <div className="hidden xl:block w-84 shrink-0 h-full">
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
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowCitations(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-88 max-w-[90vw] h-full shadow-2xl">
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
          className="fixed right-4 top-4 z-50 md:hidden flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink border border-line shadow-md cursor-pointer"
          aria-label="Đóng danh sách hội thoại"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
