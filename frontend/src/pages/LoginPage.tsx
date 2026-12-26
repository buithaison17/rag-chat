import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Lock,
  Moon,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { getApiErrorMessage } from '../lib/api';

const ARCH_LAYERS = [
  {
    step: '01',
    title: 'Trích xuất & Làm sạch Thông minh',
    desc: 'Tự động khử header lặp PDF, phân đoạn ngữ nghĩa từ PDF, DOCX, TXT, Markdown.',
  },
  {
    step: '02',
    title: 'Hybrid Search + Multi-turn Memory',
    desc: 'Kết hợp Dense Embedding + BM25 và tự động nhớ lịch sử hội thoại trên PostgreSQL.',
  },
  {
    step: '03',
    title: 'SSE Streaming & Công thức KaTeX',
    desc: 'Truyền câu trả lời từng chữ theo thời gian thực kèm trích dẫn nguồn đối chiếu.',
  },
  {
    step: '04',
    title: 'Agentic RAG & Ragas Evaluation',
    desc: 'Agent tự gọi công cụ đa bước, chấm điểm Ragas và phân loại cảm xúc tiếng Việt.',
  },
];

export function LoginPage() {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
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
    <div className="min-h-screen grid lg:grid-cols-12 bg-canvas text-ink">
      {/* Left Architectural Blueprint Showcase */}
      <div className="hidden lg:flex lg:col-span-7 flex-col justify-between border-r border-line bg-surface bg-dot-grid p-12 relative overflow-hidden">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-base font-bold tracking-tight">RAG Studio</p>
              <p className="font-mono text-[11px] text-ink-muted">PTIT INT14151 · Document Intelligence</p>
            </div>
          </div>
          <span className="rounded-full border border-line bg-surface px-3 py-1 font-mono text-[11px] text-ink-muted">
            v2.0 · Streaming + KaTeX
          </span>
        </div>

        <div className="max-w-xl space-y-8 my-auto py-8">
          <div className="space-y-3">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-brand">
              Enterprise Knowledge Assistant
            </p>
            <h1 className="font-display text-4xl font-bold tracking-tight leading-[1.15] text-ink">
              Hỏi đáp tài liệu nội bộ chính xác, minh bạch từng trích dẫn.
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              Nền tảng RAG 4 tầng điều phối đa mô hình Gemini, Llama 3 và Mistral — lưu trữ bền vững trên
              PostgreSQL, kiểm soát quyền truy cập và đánh giá tự động bằng Ragas.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            {ARCH_LAYERS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-line bg-surface/95 p-4 shadow-2xs"
              >
                <span className="font-mono text-xs font-semibold text-brand">{item.step}</span>
                <h2 className="mt-2 font-display text-sm font-semibold text-ink">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line pt-4 font-mono text-[11px] text-ink-muted">
          <span>FastAPI · PostgreSQL 16 · ChromaDB / FAISS</span>
          <span>React 19 · Tailwind CSS</span>
        </div>
      </div>

      {/* Right Auth Column */}
      <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex lg:hidden items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <span className="font-display text-sm font-bold">RAG Studio</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="ml-auto inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            aria-label="Chuyển đổi giao diện Sáng/Tối"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="mx-auto w-full max-w-sm space-y-6 my-auto py-8 animate-fade-up">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink">Chào mừng trở lại</h2>
            <p className="text-sm text-ink-muted">Đăng nhập để mở không gian tra cứu tài liệu nội bộ.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Tài khoản"
              name="username_or_email"
              type="text"
              autoComplete="username"
              spellCheck={false}
              icon={<UserIcon className="h-4 w-4" />}
              placeholder="admin hoặc email@ragchat.dev"
              value={usernameOrEmail}
              onChange={(e) => setUsernameOrEmail(e.target.value)}
            />
            <Input
              label="Mật khẩu"
              name="password"
              type="password"
              autoComplete="current-password"
              icon={<Lock className="h-4 w-4" />}
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {error && (
              <div
                className="rounded-xl border border-danger/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-danger"
                role="alert"
              >
                {error}
              </div>
            )}

            <Button type="submit" loading={submitting} className="w-full" size="lg">
              Đăng nhập
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>

          <p className="text-center text-sm text-ink-muted">
            Chưa có tài khoản?{' '}
            <Link to="/register" className="font-semibold text-brand hover:underline">
              Tạo tài khoản mới
            </Link>
          </p>
        </div>

        <p className="text-center text-xs text-ink-muted">
          Bảo vệ bởi JWT Auth · RBAC · Rate Limit
        </p>
      </div>
    </div>
  );
}
