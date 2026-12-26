import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  FileText,
  FlaskConical,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { cn } from '../../lib/utils';
import { Badge } from '../common/UI';

interface NavItem {
  to: string;
  label: string;
  icon: typeof MessageSquareText;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/chat', label: 'Hỏi đáp RAG', icon: MessageSquareText },
  { to: '/documents', label: 'Kho tài liệu', icon: FileText },
  { to: '/admin/evaluate', label: 'Đánh giá Ragas', icon: FlaskConical, adminOnly: true },
  { to: '/admin/dashboard', label: 'Quản trị & Thống kê', icon: BarChart3, adminOnly: true },
  { to: '/settings', label: 'Cài đặt tài khoản', icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-ink">
      {/* Desktop Rail / Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-line bg-surface">
        <div className="flex h-14 items-center gap-2.5 border-b border-line px-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-ink">RAG Assistant</p>
            <p className="truncate font-mono text-[11px] text-ink-muted">Internal Doc QA</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3 overflow-y-auto" aria-label="Điều hướng chính">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150 cursor-pointer',
                    isActive
                      ? 'bg-brand-soft text-brand'
                      : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-line p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted/70 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-ink">{user?.username}</p>
              <p className="truncate text-[11px] text-ink-muted">{user?.email}</p>
            </div>
            <Badge tone={isAdmin ? 'brand' : 'neutral'} className="shrink-0">
              {isAdmin ? (
                <>
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                  Admin
                </>
              ) : (
                'User'
              )}
            </Badge>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer"
              aria-label="Chuyển đổi giao diện Sáng/Tối"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  Sáng
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  Tối
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:border-danger/40 hover:text-danger transition-colors cursor-pointer"
              aria-label="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Thoát
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Topbar */}
        <header className="flex lg:hidden h-14 shrink-0 items-center justify-between border-b border-line bg-surface px-4">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink hover:bg-surface-muted cursor-pointer"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <span className="text-sm font-semibold text-ink">RAG Assistant</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink-muted hover:bg-surface-muted cursor-pointer"
            aria-label="Chuyển giao diện Sáng/Tối"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-64 max-w-[80vw] flex-col bg-surface border-r border-line shadow-xl">
              <div className="flex h-14 items-center justify-between border-b border-line px-4">
                <span className="text-sm font-semibold text-ink">RAG Assistant</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted cursor-pointer"
                  aria-label="Đóng menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 space-y-1 p-3">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-brand-soft text-brand'
                            : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </nav>
              <div className="border-t border-line p-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-line px-3 py-2 text-sm font-medium text-danger hover:bg-red-500/10 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Đăng xuất ({user?.username})
                </button>
              </div>
            </div>
          </div>
        )}

        <main className="flex-1 min-h-0 overflow-hidden">{children}</main>
      </div>
    </div>
  );
}
