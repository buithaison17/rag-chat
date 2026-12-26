export interface User {
  id: string;
  email: string;
  username: string;
  role: 'admin' | 'user' | string;
  is_active: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  database: string;
  ai_service: string;
}

export interface ModelsResponse {
  embeddings: string[];
  llms: string[];
  stores: string[];
  defaults: {
    embedding: string;
    llm: string;
    store: string;
  };
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  default_llm: string;
  default_embedding: string;
  default_store: string;
  created_at: string;
  updated_at: string;
}

export interface MessageSource {
  id: string;
  source_index: number;
  document_name: string;
  page: number | null;
  content: string;
}

export interface AgentStep {
  tool: string;
  input: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  llm: string | null;
  embedding: string | null;
  store: string | null;
  hybrid: boolean;
  use_agent: boolean;
  agent_steps: AgentStep[];
  latency_ms: number | null;
  created_at: string;
  sources: MessageSource[];
}

export interface ConversationDetail extends Conversation {
  messages: Message[];
}

export interface ChatAskRequest {
  question: string;
  llm?: string;
  embedding?: string;
  store?: string;
  top_k?: number;
  hybrid?: boolean;
  use_agent?: boolean;
}

export interface ChatAskResponse {
  user_message: Message;
  assistant_message: Message;
}

export interface DocumentItem {
  id: string;
  filename: string;
  folder: string;
  size_bytes: number;
  uploaded_by: string | null;
  created_at: string;
}

export interface IngestRun {
  id: string;
  embedding: string;
  store: string;
  status: 'running' | 'success' | 'failed';
  chunks_count: number | null;
  files_count: number | null;
  errors: string[];
  triggered_by: string | null;
  created_at: string;
}

export interface FeedbackItem {
  id: string;
  message_id: string;
  user_id: string;
  rating: 'like' | 'dislike';
  note: string;
  sentiment: string | null;
  created_at: string;
}

export interface EvaluateSample {
  question: string;
  ground_truth: string;
}

export interface EvaluationRun {
  id: string;
  embedding: string;
  llm: string;
  store: string;
  judge: string;
  metrics: {
    samples?: number;
    avg_latency_ms?: number;
    scores?: Record<string, number>;
    [key: string]: unknown;
  };
  triggered_by: string | null;
  created_at: string;
}

export interface ClassifyResultItem {
  text?: string;
  label: string;
  confidence?: number;
  probs?: Record<string, number>;
}

export interface ModelStatsItem {
  llm: string;
  total_messages: number;
  avg_latency_ms: number | null;
  likes: number;
  dislikes: number;
}

export interface AdminStats {
  total_users: number;
  total_documents: number;
  total_conversations: number;
  total_messages: number;
  total_feedbacks: number;
  like_count: number;
  dislike_count: number;
  avg_latency_ms: number | null;
  sentiment_distribution: Record<string, number>;
  by_llm: ModelStatsItem[];
}
