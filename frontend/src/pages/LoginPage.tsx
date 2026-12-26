import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Database, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../lib/api';

const HIGHLIGHTS = [
  {
    icon: Layers,
    title: 'Kiến trúc RAG 4 tầng',
    desc: 'Truy xuất ngữ nghĩa kết hợp BM25 Hybrid Search & trích dẫn nguồn chính xác đến từng đoạn.',
  },
  {
    icon: Sparkles,
    title: 'Đa mô hình LLM & Agent',
    desc: 'Linh hoạt chuyển đổi Gemini, Llama 3, Mistral và chế độ Agent suy luận nhiều bước.',
  },
  {
    icon: Database,
    title: 'Hội thoại nhớ ngữ cảnh',
    desc: 'Lưu toàn bộ lịch sử, trích dẫn và đánh giá Ragas bền vững trên PostgreSQL.',
  },
  {
    icon: ShieldCheck,
    title: 'Bảo mật & Phân quyền RBAC',
    desc: 'Kiểm soát quyền quản trị tài liệu, giới hạn tốc độ truy vấn và chuẩn hóa đầu vào.',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!usernameOrEmail.trim() || !password) {
      setError('Vui lòng nhập đầy đủ tài khoản và mật khẩu.');
      return;
    }
    setSubmitting(true);
    try {
      await login(usernameOrEmail.trim(), password);
      toast.success('Đăng nhập thành công');
      navigate('/chat', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Đăng nhập thất bại'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-canvas text-ink">
      {/* Left Brand Column */}
      <div className="hidden lg:flex flex-col justify-between border-r border-line bg-surface p-12">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight">RAG Assistant</p>
            <p className="font-mono text-xs text-ink-muted">PTIT INT14151 · Document QA</p>
          </div>
        </div>

        <div className="max-w-lg space-y-8">
          <div className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight leading-tight text-ink">
              Trợ lý hỏi đáp tài liệu nội bộ dựa trên RAG
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Tra cứu tức thì từ PDF, DOCX, Markdown và văn bản nội bộ với câu trả lời bám sát ngữ cảnh,
              kèm nguồn trích dẫn minh bạch và vòng lặp phản hồi tự động.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {HIGHLIGHTS.map((h) => {
              const Icon = h.icon;
              return (
                <div
                  key={h.title}
                  className="flex items-start gap-3.5 rounded-xl border border-line bg-canvas/70 p-4"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-ink">{h.title}</h2>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{h.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="font-mono text-xs text-ink-muted">FastAPI · PostgreSQL · ChromaDB / FAISS · LangChain</p>
      </div>

      {/* Right Form Column */}
      <div className="flex flex-col items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6 rounded-2xl border border-line bg-surface p-8 shadow-xs">
          <div className="space-y-1.5">
            <div className="flex lg:hidden items-center gap-2 mb-4">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
                <BookOpen className="h-4 w-4" />
              </div>
              <span className="text-sm font-bold">RAG Assistant</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-ink">Đăng nhập</h2>
            <p className="text-sm text-ink-muted">Nhập tài khoản của bạn để tiếp tục tra cứu tài liệu.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Username hoặc Email"
              name="username_or_email"
              type="text"
              autoComplete="username"
              spellCheck={false}
              placeholder="admin hoặc email@congty.vn"
              value={usernameOrEmail}
              onChange={(e) => setUsernameOrEmail(e.target.value)}
            />
            <Input
              label="Mật khẩu"
              name="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <div
                className="rounded-lg border border-danger/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-danger"
                role="alert"
              >
                {error}
              </div>
            )}

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              Đăng nhập
            </Button>
          </form>

          <p className="text-center text-sm text-ink-muted">
            Chưa có tài khoản?{' '}
            <Link to="/register" className="font-semibold text-brand hover:underline">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
