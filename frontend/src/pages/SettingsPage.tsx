import { useState, type FormEvent } from 'react';
import { KeyRound, Moon, ShieldCheck, Sun, User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Input } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { api, getApiErrorMessage } from '../lib/api';
import { formatDateTime } from '../lib/utils';

export function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const { theme, setTheme } = useTheme();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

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
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Cài đặt tài khoản</h1>
          <p className="mt-1 text-sm text-ink-muted">Quản lý thông tin hồ sơ, bảo mật mật khẩu và giao diện hiển thị.</p>
        </div>

        {/* Profile Card */}
        <section className="rounded-xl border border-line bg-surface p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <UserIcon className="h-4 w-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink">Thông tin hồ sơ</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 text-sm">
            <div className="rounded-lg border border-line bg-canvas/60 p-3.5">
              <p className="text-xs text-ink-muted">Tên đăng nhập</p>
              <p className="mt-1 font-mono font-medium text-ink">{user?.username}</p>
            </div>
            <div className="rounded-lg border border-line bg-canvas/60 p-3.5">
              <p className="text-xs text-ink-muted">Email</p>
              <p className="mt-1 font-medium text-ink">{user?.email}</p>
            </div>
            <div className="rounded-lg border border-line bg-canvas/60 p-3.5">
              <p className="text-xs text-ink-muted">Vai trò</p>
              <div className="mt-1.5">
                <Badge tone={isAdmin ? 'brand' : 'neutral'}>
                  {isAdmin && <ShieldCheck className="h-3 w-3" />}
                  {isAdmin ? 'Quản trị viên (Admin)' : 'Người dùng (User)'}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border border-line bg-canvas/60 p-3.5">
              <p className="text-xs text-ink-muted">Ngày tạo</p>
              <p className="mt-1 font-mono text-xs text-ink">
                {user?.created_at ? formatDateTime(user.created_at) : '—'}
              </p>
            </div>
          </div>
        </section>

        {/* Theme Card */}
        <section className="rounded-xl border border-line bg-surface p-6 space-y-4">
          <h2 className="text-base font-semibold text-ink">Giao diện hiển thị</h2>
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
              }`}
            >
              <Sun className="h-4 w-4" />
              Chế độ Sáng
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 rounded-lg border px-4 py-3 text-sm font-medium transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line bg-surface text-ink-muted hover:bg-surface-muted'
              }`}
            >
              <Moon className="h-4 w-4" />
              Chế độ Tối
            </button>
          </div>
        </section>

        {/* Change Password */}
        <section className="rounded-xl border border-line bg-surface p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-4 w-4 text-brand" aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink">Đổi mật khẩu</h2>
          </div>

          <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
            <Input
              label="Mật khẩu hiện tại"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="Mật khẩu mới"
              type="password"
              autoComplete="new-password"
              helperText="Tối thiểu 6 ký tự"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Xác nhận mật khẩu mới"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" loading={saving}>
              Cập nhật mật khẩu
            </Button>
          </form>
        </section>
      </div>
    </div>
  );
}
