import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  ShieldCheck,
  ThumbsUp,
  Unlock,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Card } from '../components/common/UI';
import { useAuth } from '../contexts/AuthContext';
import { api, getApiErrorMessage } from '../lib/api';
import { cn, formatDateTime } from '../lib/utils';
import type { AdminStats, FeedbackItem, User } from '../types/api';

const PIE_COLORS = ['#2563EB', '#059669', '#D97706', '#DC2626', '#0891B2'];

export function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const queryClient = useQueryClient();
  const [ratingFilter, setRatingFilter] = useState('');

  const { data: stats } = useQuery({
    queryKey: ['admin-stats'],
    queryFn: async () => (await api.get<AdminStats>('/api/admin/stats')).data,
  });

  const { data: users = [] } = useQuery({
    queryKey: ['admin-users'],
    queryFn: async () => (await api.get<User[]>('/api/admin/users')).data,
  });

  const { data: feedbacks = [] } = useQuery({
    queryKey: ['admin-feedbacks', ratingFilter],
    queryFn: async () =>
      (
        await api.get<FeedbackItem[]>('/api/feedbacks', {
          params: { rating: ratingFilter || undefined, limit: 30 },
        })
      ).data,
  });

  const handleUpdateUser = async (target: User, patch: { role?: string; is_active?: boolean }) => {
    try {
      await api.patch(`/api/admin/users/${target.id}`, patch);
      toast.success(`Đã cập nhật tài khoản ${target.username}`);
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Không thể cập nhật người dùng'));
    }
  };

  const sentimentData = Object.entries(stats?.sentiment_distribution ?? {}).map(([name, value]) => ({
    name,
    value,
  }));

  const likeRate =
    stats && stats.total_feedbacks > 0
      ? Math.round((stats.like_count / stats.total_feedbacks) * 100)
      : null;

  return (
    <div className="h-full overflow-y-auto p-6 lg:p-8">
      <div className="mx-auto max-w-6xl space-y-6 animate-fade-up">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            Quản trị & Thống kê hệ thống
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Giám sát hiệu suất LLM, vòng lặp phản hồi cảm xúc và kiểm soát tài khoản người dùng.
          </p>
        </div>

        {/* 4 Swiss Bento KPI Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Người dùng</p>
              <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                {stats?.total_users ?? 0}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {stats?.total_conversations ?? 0} cuộc trò chuyện
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
              <Users className="h-5 w-5" />
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Kho tài liệu</p>
              <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                {stats?.total_documents ?? 0}
              </p>
              <p className="mt-1 text-xs text-ink-muted">Đã đồng bộ PostgreSQL</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-accent">
              <FileText className="h-5 w-5" />
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Tin nhắn & Độ trễ TB</p>
              <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                {stats?.total_messages ?? 0}
              </p>
              <p className="mt-1 font-mono text-xs text-ink-muted tabular-nums">
                Avg: {stats?.avg_latency_ms != null ? `${(stats.avg_latency_ms / 1000).toFixed(2)}s` : '—'}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-accent">
              <Clock className="h-5 w-5" />
            </div>
          </Card>

          <Card className="p-5 flex items-start justify-between">
            <div>
              <p className="text-xs font-medium text-ink-muted">Tỷ lệ hài lòng</p>
              <p className="mt-2 font-mono text-2xl font-bold text-ink tabular-nums">
                {likeRate != null ? `${likeRate}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-ink-muted tabular-nums">
                {stats?.like_count ?? 0} Like · {stats?.dislike_count ?? 0} Dislike
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-success">
              <ThumbsUp className="h-5 w-5" />
            </div>
          </Card>
        </div>

        {/* Charts Row */}
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2 p-5">
            <div className="mb-4 flex items-center gap-2">
              <Activity className="h-4 w-4 text-brand" />
              <h2 className="font-display text-sm font-semibold text-ink">Hiệu suất theo mô hình LLM</h2>
            </div>
            {stats?.by_llm?.length ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.by_llm}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                    <XAxis dataKey="llm" tick={{ fontSize: 12, fill: '#94a3b8' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#94a3b8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--line)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="total_messages" name="Số câu trả lời" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="likes" name="Like" fill="#059669" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="dislikes" name="Dislike" fill="#DC2626" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-ink-muted">Chưa có dữ liệu thống kê theo LLM.</p>
            )}
          </Card>

          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-brand" />
              <h2 className="font-display text-sm font-semibold text-ink">Phân bố cảm xúc Feedback</h2>
            </div>
            {sentimentData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sentimentData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {sentimentData.map((entry, idx) => (
                        <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--line)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-16 text-center text-xs text-ink-muted">Chưa có dữ liệu cảm xúc phản hồi.</p>
            )}
          </Card>
        </div>

        {/* User Management */}
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-brand" />
              <h2 className="font-display text-sm font-semibold text-ink">Quản lý tài khoản người dùng</h2>
            </div>
            <Badge tone="neutral">{users.length} tài khoản</Badge>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-4 py-2.5">Tài khoản</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Vai trò</th>
                  <th className="px-4 py-2.5">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.map((u) => {
                  const isSelf = u.id === currentUser?.id;
                  return (
                    <tr key={u.id} className="hover:bg-surface-muted/40 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-soft font-mono text-[10px] font-bold text-brand">
                            {u.username.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="font-mono font-semibold text-ink">
                            {u.username} {isSelf && <span className="text-brand font-sans">(Bạn)</span>}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink-muted">{u.email}</td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Vai trò của ${u.username}`}
                          disabled={isSelf}
                          value={u.role}
                          onChange={(e) => void handleUpdateUser(u, { role: e.target.value })}
                          className="h-7 rounded-lg border border-line bg-canvas px-2 font-mono text-xs text-ink disabled:opacity-50 cursor-pointer"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={u.is_active ? 'success' : 'danger'}>
                          {u.is_active ? 'Hoạt động' : 'Đã khóa'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isSelf}
                          onClick={() => void handleUpdateUser(u, { is_active: !u.is_active })}
                        >
                          {u.is_active ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              Khóa
                            </>
                          ) : (
                            <>
                              <Unlock className="h-3.5 w-3.5" />
                              Mở khóa
                            </>
                          )}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Feedback Feed */}
        <Card className="overflow-hidden">
          <div className="border-b border-line px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-ink">Phản hồi gần đây</h2>
            <div className="inline-flex items-center rounded-xl border border-line bg-canvas p-0.5 text-xs">
              {[
                { value: '', label: 'Tất cả' },
                { value: 'like', label: 'Like' },
                { value: 'dislike', label: 'Dislike' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRatingFilter(opt.value)}
                  className={cn(
                    'rounded-lg px-2.5 py-1 font-medium transition-colors cursor-pointer',
                    ratingFilter === opt.value
                      ? 'bg-surface text-ink shadow-2xs'
                      : 'text-ink-muted hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {feedbacks.length === 0 ? (
            <p className="p-8 text-center text-xs text-ink-muted">Chưa có phản hồi nào.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-2.5">Đánh giá</th>
                    <th className="px-4 py-2.5">Cảm xúc</th>
                    <th className="px-4 py-2.5">Ghi chú</th>
                    <th className="px-4 py-2.5">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {feedbacks.map((fb) => (
                    <tr key={fb.id} className="hover:bg-surface-muted/40 transition-colors">
                      <td className="px-4 py-3">
                        <Badge tone={fb.rating === 'like' ? 'success' : 'danger'}>{fb.rating}</Badge>
                      </td>
                      <td className="px-4 py-3 text-ink-muted">{fb.sentiment || '—'}</td>
                      <td className="px-4 py-3 text-ink max-w-md">{fb.note || '—'}</td>
                      <td className="px-4 py-3 font-mono text-ink-muted tabular-nums">
                        {formatDateTime(fb.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
