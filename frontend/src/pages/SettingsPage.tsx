import { useState, type FormEvent } from 'react';
import { Check, KeyRound, Moon, ShieldCheck, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card, Input } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { api, getApiErrorMessage } from '../lib/api';
import { cn, formatDateTime } from '../lib/utils';

export function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const initials = (user?.username || 'U').slice(0, 2).toUpperCase();

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentPassword || !newPassword) {
      toast.error('Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Mật khẩu mới phải có ít nhất 6 ký tự');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }
    setSaving(true);
    try {
      await api.post('/api/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success('Đổi mật khẩu thành công');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể đổi mật khẩu'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6 animate-fade-up">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">Cài đặt tài khoản</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Quản lý hồ sơ cá nhân, chủ đề giao diện và bảo mật mật khẩu đăng nhập.
          </p>
        </div>

        {/* Profile Banner */}
        <Card className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-brand-soft font-mono text-xl font-bold text-brand border border-brand/20">
              {initials}
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-bold text-ink">{user?.username}</h2>
                <Badge tone={isAdmin ? 'brand' : 'neutral'}>
                  {isAdmin && <ShieldCheck className="h-3 w-3" />}
                  {isAdmin ? 'Quản trị viên' : 'Người dùng'}
                </Badge>
              </div>
              <p className="text-sm text-ink-muted">{user?.email}</p>
              <p className="font-mono text-xs text-ink-muted">
                Tham gia: {user?.created_at ? formatDateTime(user.created_at) : '—'}
              </p>
            </div>
          </div>
        </Card>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Theme Visual Picker */}
          <Card className="lg:col-span-5 p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Giao diện hiển thị</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Tối ưu độ tương phản đọc tài liệu cả ban ngày lẫn ban đêm.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Light Preview Card */}
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={cn(
                  'group relative rounded-xl border p-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  theme === 'light'
                    ? 'border-brand ring-2 ring-brand/15 bg-brand-soft/30'
                    : 'border-line hover:border-line-strong bg-surface',
                )}
              >
                <div className="mb-3 h-16 rounded-lg border border-slate-200 bg-[#f6f8fa] p-2 space-y-1.5">
                  <div className="h-2 w-10 rounded bg-slate-300" />
                  <div className="h-2 w-16 rounded bg-blue-500/80" />
                  <div className="h-2 w-12 rounded bg-slate-200" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Sun className="h-3.5 w-3.5 text-amber-500" />
                    Sáng
                  </span>
                  {theme === 'light' && <Check className="h-3.5 w-3.5 text-brand" />}
                </div>
              </button>

              {/* Dark Preview Card */}
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={cn(
                  'group relative rounded-xl border p-3 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                  theme === 'dark'
                    ? 'border-brand ring-2 ring-brand/15 bg-brand-soft/30'
                    : 'border-line hover:border-line-strong bg-surface',
                )}
              >
                <div className="mb-3 h-16 rounded-lg border border-slate-800 bg-[#090d16] p-2 space-y-1.5">
                  <div className="h-2 w-10 rounded bg-slate-700" />
                  <div className="h-2 w-16 rounded bg-blue-500" />
                  <div className="h-2 w-12 rounded bg-slate-800" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Moon className="h-3.5 w-3.5 text-blue-400" />
                    Tối
                  </span>
                  {theme === 'dark' && <Check className="h-3.5 w-3.5 text-brand" />}
                </div>
              </button>
            </div>
          </Card>

          {/* Change Password */}
          <Card className="lg:col-span-7 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-ink">Đổi mật khẩu</h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <Input
                label="Mật khẩu hiện tại"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Mật khẩu mới"
                  type="password"
                  autoComplete="new-password"
                  helperText="Tối thiểu 6 ký tự"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Input
                  label="Xác nhận mật khẩu"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              <div className="flex justify-end pt-1">
                <Button type="submit" loading={saving}>
                  Cập nhật mật khẩu
                </Button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
