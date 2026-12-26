import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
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
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import type { HealthResponse } from '../../types/api';

interface NavItem {
  to: string;
  label: string;
  icon: typeof MessageSquareText;
  group: 'workspace' | 'admin';
}

const NAV_ITEMS: NavItem[] = [
  { to: '/chat', label: 'Hỏi đáp RAG', icon: MessageSquareText, group: 'workspace' },
  { to: '/documents', label: 'Kho tài liệu', icon: FileText, group: 'workspace' },
  { to: '/settings', label: 'Cài đặt', icon: Settings, group: 'workspace' },
  { to: '/admin/evaluate', label: 'Đánh giá Ragas', icon: FlaskConical, group: 'admin' },
  { to: '/admin/dashboard', label: 'Thống kê & User', icon: BarChart3, group: 'admin' },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { user, isAdmin, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const { data: health } = useQuery({
    queryKey: ['system-health'],
    queryFn: async () => (await api.get<HealthResponse>('/health')).data,
    refetchInterval: 30000,
    staleTime: 25000,
    retry: false,
  });

  const workspaceItems = NAV_ITEMS.filter((i) => i.group === 'workspace');
  const adminItems = isAdmin ? NAV_ITEMS.filter((i) => i.group === 'admin') : [];

  const initials = (user?.username || 'U').slice(0, 2).toUpperCase();
  const isHealthy = health?.status === 'ok';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const renderNavLinks = (onNavigate?: () => void) => (
    <div className="space-y-5">
      <div>
        <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted/80">
          Workspace
        </p>
        <div className="space-y-0.5">
          {workspaceItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                    isActive
                      ? 'bg-brand-soft text-brand font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-brand'
                      : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      {adminItems.length > 0 && (
        <div>
          <p className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-muted/80">
            Quản trị hệ thống
          </p>
          <div className="space-y-0.5">
            {adminItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'relative flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 cursor-pointer',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
                      isActive
                        ? 'bg-brand-soft text-brand font-semibold before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[3px] before:rounded-r-full before:bg-brand'
                        : 'text-ink-muted hover:bg-surface-muted hover:text-ink',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-line bg-surface">
        {/* Brand Header */}
        <div className="flex h-15 items-center justify-between border-b border-line px-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand text-white shadow-xs">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold tracking-tight text-ink">
                RAG Studio
              </p>
              <p className="truncate font-mono text-[10px] text-ink-muted">Knowledge QA</p>
            </div>
          </div>
          <span
            title={
              health
                ? `DB: ${health.database} · AI: ${health.ai_service}`
                : 'Đang kiểm tra trạng thái hệ thống'
            }
            className={cn(
              'inline-flex h-2.5 w-2.5 rounded-full shrink-0 ring-4',
              isHealthy
                ? 'bg-emerald-500 ring-emerald-500/15'
                : health
                  ? 'bg-amber-500 ring-amber-500/15'
                  : 'bg-slate-400 ring-slate-400/15',
            )}
          />
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Điều hướng chính">
          {renderNavLinks()}
        </nav>

        {/* Bottom User & Quick Actions */}
        <div className="border-t border-line p-3 space-y-2.5">
          <div className="flex items-center gap-2.5 rounded-xl border border-line bg-canvas/70 px-2.5 py-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft font-mono text-xs font-bold text-brand">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <p className="truncate text-xs font-semibold text-ink">{user?.username}</p>
                {isAdmin && (
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" aria-label="Admin" />
                )}
              </div>
              <p className="truncate text-[11px] text-ink-muted">{user?.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-ink-muted hover:bg-surface-muted hover:text-ink transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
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
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2 text-xs font-medium text-ink-muted hover:border-danger/40 hover:bg-red-500/5 hover:text-danger transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              aria-label="Đăng xuất"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Thoát
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Mobile Header */}
        <header className="flex lg:hidden h-14 shrink-0 items-center justify-between border-b border-line bg-surface px-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-ink hover:bg-surface-muted cursor-pointer"
              aria-label="Mở menu điều hướng"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand text-white">
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
              <span className="font-display text-sm font-bold text-ink">RAG Studio</span>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-ink-muted hover:bg-surface-muted cursor-pointer"
            aria-label="Chuyển giao diện Sáng/Tối"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 flex w-68 max-w-[82vw] flex-col bg-surface border-r border-line shadow-2xl">
              <div className="flex h-14 items-center justify-between border-b border-line px-4">
                <span className="font-display text-sm font-bold text-ink">RAG Studio</span>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-surface-muted cursor-pointer"
                  aria-label="Đóng menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto px-3 py-4">
                {renderNavLinks(() => setMobileOpen(false))}
              </nav>
              <div className="border-t border-line p-3">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm font-medium text-danger hover:bg-red-500/10 cursor-pointer"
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
