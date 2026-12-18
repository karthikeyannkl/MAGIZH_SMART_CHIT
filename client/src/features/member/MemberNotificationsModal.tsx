import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, CheckCheck, MailOpen } from 'lucide-react';
import type { MemberNotificationView } from '@magizh/shared';
import {
  markAllMemberNotificationsRead,
  markMemberNotificationRead,
} from '../../services/memberApi';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';

interface MemberNotificationsModalProps {
  open: boolean;
  onClose: () => void;
  notifications: MemberNotificationView[];
  unreadCount: number;
  isLoading: boolean;
}

function formatNotifDate(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MemberNotificationsModal({
  open,
  onClose,
  notifications,
  unreadCount,
  isLoading,
}: MemberNotificationsModalProps) {
  const queryClient = useQueryClient();

  const markOneMutation = useMutation({
    mutationFn: markMemberNotificationRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['member-notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: markAllMemberNotificationsRead,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['member-notifications'] });
    },
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Notifications"
      subtitle={
        unreadCount > 0
          ? `You have ${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}.`
          : 'All portal updates are up to date.'
      }
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          {unreadCount > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => markAllMutation.mutate()}
              disabled={markAllMutation.isPending}
            >
              <CheckCheck className="h-4 w-4" />
              {markAllMutation.isPending ? 'Updating...' : 'Mark All as Read'}
            </Button>
          ) : (
            <span className="text-xs text-brand-muted">No unread alerts</span>
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      }
    >
      <div className="max-h-[60vh] overflow-y-auto space-y-3 pr-0.5">
        {isLoading ? (
          <p className="py-8 text-center text-sm text-brand-muted">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-brand-cream text-brand-muted mx-auto">
              <Bell className="h-5 w-5" />
            </span>
            <p className="text-sm font-medium text-brand-ink">No notifications yet</p>
            <p className="text-xs text-brand-muted">
              Account activations, payment verifications, seat allocations, and admin announcements appear here.
            </p>
          </div>
        ) : (
          notifications.map((n) => {
            const isUnread = n.readAt === null;
            return (
              <div
                key={n.id}
                className={`rounded-card border p-3.5 transition-colors ${
                  isUnread
                    ? 'border-brand-emerald/40 bg-brand-emerald-soft/40'
                    : 'border-brand-border bg-brand-surface'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {isUnread && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-brand-cta"
                        aria-label="Unread"
                      />
                    )}
                    <span className="inline-flex rounded-full border border-brand-border bg-brand-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-muted">
                      {n.category}
                    </span>
                    <span className="text-[11px] text-brand-muted">{formatNotifDate(n.createdAt)}</span>
                  </div>

                  {isUnread ? (
                    <button
                      type="button"
                      onClick={() => markOneMutation.mutate(n.id)}
                      disabled={markOneMutation.isPending}
                      className="inline-flex items-center gap-1 rounded-control border border-brand-emerald/30 bg-brand-surface px-2 py-1 text-[11px] font-semibold text-brand-emerald hover:bg-brand-emerald-soft transition-colors"
                    >
                      <Check className="h-3 w-3" />
                      Mark Read
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-muted">
                      <MailOpen className="h-3 w-3" />
                      Read
                    </span>
                  )}
                </div>

                <h4 className="mt-2 text-sm font-bold text-brand-ink">{n.title}</h4>
                <p className="mt-1 text-xs sm:text-sm text-brand-ink/85 leading-relaxed whitespace-pre-line">
                  {n.body}
                </p>
              </div>
            );
          })
        )}
      </div>
    </Modal>
  );
}
