import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, Lock, Mail, Moon, Sun, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { getApiErrorMessage } from '../lib/api';

export function RegisterPage() {
  const { register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email.trim() || !username.trim() || !password) {
      setError('Vui lòng điền đầy đủ thông tin.');
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,50}$/.test(username.trim())) {
      setError('Username phải từ 3–50 ký tự, chỉ gồm chữ, số và ký tự _ . -');
      return;
    }
    if (password.length < 6) {
      setError('Mật khẩu phải có ít nhất 6 ký tự.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.');
      return;
    }

    setSubmitting(true);
    try {
      await register(email.trim(), username.trim(), password);
      toast.success('Tạo tài khoản thành công');
      navigate('/chat', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Đăng ký thất bại'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-canvas bg-dot-grid p-6 text-ink">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link to="/login" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="font-display text-base font-bold tracking-tight">RAG Studio</span>
        </Link>

        <button
          type="button"
          onClick={toggleTheme}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          aria-label="Chuyển đổi giao diện Sáng/Tối"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>

      <div className="mx-auto my-8 w-full max-w-md rounded-2xl border border-line bg-surface p-8 shadow-sm animate-fade-up space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold tracking-tight">Tạo tài khoản mới</h1>
          <p className="text-sm text-ink-muted">
            Lưu trữ lịch sử hội thoại, trích dẫn nguồn và trải nghiệm hỏi đáp thông minh.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            icon={<Mail className="h-4 w-4" />}
            placeholder="ban@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Tên đăng nhập"
            name="username"
            type="text"
            autoComplete="username"
            spellCheck={false}
            icon={<UserIcon className="h-4 w-4" />}
            placeholder="nguyen_van_a"
            helperText="3–50 ký tự, không dấu, không khoảng trắng"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Input
            label="Mật khẩu"
            name="password"
            type="password"
            autoComplete="new-password"
            icon={<Lock className="h-4 w-4" />}
            placeholder="Tối thiểu 6 ký tự"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Xác nhận mật khẩu"
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            icon={<Lock className="h-4 w-4" />}
            placeholder="Nhập lại mật khẩu"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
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
            Tạo tài khoản
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>

        <p className="text-center text-sm text-ink-muted">
          Đã có tài khoản?{' '}
          <Link to="/login" className="font-semibold text-brand hover:underline">
            Đăng nhập ngay
          </Link>
        </p>
      </div>

      <p className="text-center text-xs text-ink-muted">RAG Studio · Internal Knowledge Base</p>
    </div>
  );
}
