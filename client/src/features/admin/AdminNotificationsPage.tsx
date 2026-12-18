import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, MailOpen, Search, Send } from 'lucide-react';
import {
  NOTIFICATION_CATEGORIES,
  type AdminNotificationRecordView,
  type NotificationAudience,
  type NotificationCategory,
} from '@magizh/shared';
import { fetchAdminNotifications, sendAdminNotification } from '../../services/adminApi';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const AUDIENCE_OPTIONS: Array<{ value: NotificationAudience; label: string; helper: string }> = [
  {
    value: 'ALL_ACTIVE_MEMBERS',
    label: 'All Active Members',
    helper: 'Broadcasts to every approved active member account.',
  },
  {
    value: 'ALL_MEMBERS',
    label: 'All Registered Members',
    helper: 'Includes active and pending member accounts.',
  },
  {
    value: 'PLAN_MEMBERS',
    label: 'Active Members of a Specific Plan',
    helper: 'Targets members currently enrolled in the selected chit plan.',
  },
  {
    value: 'SINGLE_MEMBER',
    label: 'Single Member',
    helper: 'Sends a direct notification to one specific member.',
  },
];

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminNotificationsPage() {
  const queryClient = useQueryClient();

  const [audience, setAudience] = useState<NotificationAudience>('ALL_ACTIVE_MEMBERS');
  const [targetMemberId, setTargetMemberId] = useState('');
  const [targetPlanId, setTargetPlanId] = useState('');
  const [category, setCategory] = useState<NotificationCategory>('ANNOUNCEMENT');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [filterCategory, setFilterCategory] = useState('ALL');
  const [filterReadStatus, setFilterReadStatus] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-notifications', filterCategory, filterReadStatus, search],
    queryFn: () =>
      fetchAdminNotifications({
        category: filterCategory,
        readStatus: filterReadStatus,
        search,
      }),
  });

  const sendMutation = useMutation({
    mutationFn: sendAdminNotification,
    onSuccess: (res) => {
      setFeedback({ type: 'success', text: res.message });
      setTitle('');
      setBody('');
      queryClient.invalidateQueries({ queryKey: ['admin-notifications'] });
    },
    onError: (err) => {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to send notification.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    sendMutation.mutate({
      audience,
      targetMemberId: audience === 'SINGLE_MEMBER' ? targetMemberId : undefined,
      targetPlanId: audience === 'PLAN_MEMBERS' ? targetPlanId : undefined,
      category,
      title,
      body,
    });
  }

  const columns: DataColumn<AdminNotificationRecordView>[] = [
    {
      key: 'recipient',
      header: 'Recipient',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-emerald">{r.memberCode}</p>
          <p className="font-medium text-brand-ink">{r.memberName}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (r) => (
        <span className="inline-flex rounded-full border border-brand-border bg-brand-cream px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink">
          {r.category}
        </span>
      ),
    },
    {
      key: 'message',
      header: 'Notification',
      render: (r) => (
        <div className="max-w-md text-left">
          <p className="font-semibold text-brand-ink">{r.title}</p>
          <p className="text-xs text-brand-muted line-clamp-2 mt-0.5">{r.body}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Delivery Status',
      render: (r) =>
        r.readAt ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-brand-emerald">
            <MailOpen className="h-3 w-3" />
            Read
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            <Bell className="h-3 w-3" />
            Unread
          </span>
        ),
    },
    {
      key: 'sentAt',
      header: 'Sent At',
      align: 'right',
      render: (r) => <span className="text-xs text-brand-muted">{formatDateTime(r.createdAt)}</span>,
    },
  ];

  const memberOptions = data?.memberOptions ?? [];
  const planOptions = data?.planOptions ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Member Notifications</h2>
        <p className="text-xs sm:text-sm text-brand-muted mt-0.5">
          Send targeted or broadcast portal alerts to verified members and audit read receipts.
        </p>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Notifications Sent"
          value={String(data?.summary.totalSent ?? 0)}
          helper="System + admin alerts"
          tone="emerald"
        />
        <StatCard
          label="Unread by Members"
          value={String(data?.summary.unreadCount ?? 0)}
          helper="Pending member acknowledgement"
          tone="warning"
        />
        <StatCard
          label="Read / Acknowledged"
          value={String(data?.summary.readCount ?? 0)}
          helper="Opened in Member Portal"
          tone="emerald"
        />
      </div>

      {isError && (
        <Alert tone="danger" title="Could not load notifications">
          {error instanceof Error ? error.message : 'Unable to fetch notification records.'}
        </Alert>
      )}

      {/* Compose Form */}
      <Card>
        <div className="flex items-center gap-2 mb-4">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <Send className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-bold text-brand-ink">Compose Notification</h3>
            <p className="text-xs text-brand-muted">
              Delivered directly into each recipient&apos;s Member Portal Notification Center and recorded in Admin Audit History.
            </p>
          </div>
        </div>

        {feedback && (
          <div className="mb-4">
            <Alert
              tone={feedback.type === 'success' ? 'success' : 'danger'}
              title={feedback.type === 'success' ? 'Notification Sent' : 'Delivery Error'}
            >
              {feedback.text}
            </Alert>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="notif-audience" className="block text-xs font-semibold text-brand-ink mb-1">
                Recipient Audience
              </label>
              <select
                id="notif-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value as NotificationAudience)}
                className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
              >
                {AUDIENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-brand-muted">
                {AUDIENCE_OPTIONS.find((a) => a.value === audience)?.helper}
              </p>
            </div>

            <div>
              <label htmlFor="notif-category" className="block text-xs font-semibold text-brand-ink mb-1">
                Category
              </label>
              <select
                id="notif-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as NotificationCategory)}
                className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
              >
                {NOTIFICATION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {audience === 'SINGLE_MEMBER' && (
            <div>
              <label htmlFor="notif-member" className="block text-xs font-semibold text-brand-ink mb-1">
                Select Member
              </label>
              <select
                id="notif-member"
                value={targetMemberId}
                onChange={(e) => setTargetMemberId(e.target.value)}
                required
                className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
              >
                <option value="">-- Choose a member --</option>
                {memberOptions.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.memberCode} — {m.fullName} ({m.status})
                  </option>
                ))}
              </select>
            </div>
          )}

          {audience === 'PLAN_MEMBERS' && (
            <div>
              <label htmlFor="notif-plan" className="block text-xs font-semibold text-brand-ink mb-1">
                Select Chit Plan
              </label>
              <select
                id="notif-plan"
                value={targetPlanId}
                onChange={(e) => setTargetPlanId(e.target.value)}
                required
                className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
              >
                <option value="">-- Choose a chit plan --</option>
                {planOptions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.planCode})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="notif-title" className="block text-xs font-semibold text-brand-ink mb-1">
              Subject / Title
            </label>
            <input
              id="notif-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={120}
              placeholder="e.g., Monthly Installment Reminder — Cut-Off on 15th"
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="notif-body" className="block text-xs font-semibold text-brand-ink mb-1">
              Message
            </label>
            <textarea
              id="notif-body"
              rows={3}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
              minLength={5}
              maxLength={1000}
              placeholder="Write a clear, concise update for members..."
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2.5 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            />
          </div>

          <div className="flex justify-end">
            <Button type="submit" variant="cta" disabled={sendMutation.isPending}>
              <CheckCircle2 className="h-4 w-4" />
              {sendMutation.isPending ? 'Sending...' : 'Send Notification'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Delivery History */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="text-base font-bold text-brand-ink">Notification Delivery History</h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search member or title..."
                aria-label="Search notifications"
                className="w-full sm:w-52 rounded-control border border-brand-border bg-brand-surface pl-9 pr-3 py-1.5 text-xs text-brand-ink focus:border-brand-emerald focus:outline-none"
              />
            </div>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Filter by category"
              className="rounded-control border border-brand-border bg-brand-surface px-2.5 py-1.5 text-xs text-brand-ink focus:border-brand-emerald focus:outline-none"
            >
              <option value="ALL">All Categories</option>
              {NOTIFICATION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              value={filterReadStatus}
              onChange={(e) => setFilterReadStatus(e.target.value)}
              aria-label="Filter by read status"
              className="rounded-control border border-brand-border bg-brand-surface px-2.5 py-1.5 text-xs text-brand-ink focus:border-brand-emerald focus:outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="UNREAD">Unread Only</option>
              <option value="READ">Read Only</option>
            </select>
          </div>
        </div>

        {isLoading ? (
          <Card className="py-8 text-center text-sm text-brand-muted">
            Loading delivery history...
          </Card>
        ) : (
          <DataTable
            columns={columns}
            data={data?.notifications ?? []}
            rowKey={(r) => r.id}
            emptyMessage="No notifications have been sent yet."
          />
        )}
      </div>
    </div>
  );
}
