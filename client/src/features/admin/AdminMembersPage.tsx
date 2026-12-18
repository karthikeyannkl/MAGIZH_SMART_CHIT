import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, ShieldAlert, ShieldCheck, Users } from 'lucide-react';
import type { AccountStatus, AdminMemberListItem } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchAdminMembers, updateAdminMemberStatus } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';

export function AdminMembersPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<AdminMemberListItem | null>(null);
  const [nextStatus, setNextStatus] = useState<AccountStatus>('SUSPENDED');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading } = useQuery({
    queryKey: ['admin-members', search, statusFilter],
    queryFn: () => fetchAdminMembers({ search, status: statusFilter }),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { userId: string; status: AccountStatus; reason: string }) =>
      updateAdminMemberStatus(vars.userId, vars.status, vars.reason),
    onSuccess: (res) => {
      setSelected(null);
      setReason('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-members'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update member status.',
      });
    },
  });

  const members = data?.members ?? [];

  const columns: DataColumn<AdminMemberListItem>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (m) => (
        <div>
          <span className="font-mono text-xs font-bold text-brand-emerald">{m.memberCode}</span>
          <p className="font-semibold text-brand-ink">{m.fullName}</p>
          <p className="text-xs text-brand-muted">{m.townCity}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (m) => (
        <div className="text-xs">
          <p className="font-medium text-brand-ink">{m.mobile}</p>
          <p className="text-brand-muted break-all">{m.email}</p>
        </div>
      ),
    },
    {
      key: 'plans',
      header: 'Enrolled Plans',
      render: (m) => (
        <div className="space-y-1 text-xs">
          <p className="font-semibold text-brand-ink">
            {m.activeEnrollmentsCount} Active · {m.pendingRequestsCount} Pending
          </p>
          {m.enrollments.slice(0, 2).map((e) => (
            <p key={e.id} className="text-brand-muted">
              {e.planName} (v{e.planVersionNumber})
            </p>
          ))}
        </div>
      ),
    },
    {
      key: 'referrals',
      header: 'Referral Link',
      render: (m) => (
        <div className="text-xs">
          <p>
            By: <span className="font-mono font-semibold">{m.referredByMemberCode ?? '—'}</span>
          </p>
          <p className="text-brand-muted">Direct: {m.directReferralsCount}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (m) => <StatusBadge status={m.status} />,
    },
    {
      key: 'actions',
      header: 'Action',
      align: 'right',
      render: (m) =>
        m.status === 'ACTIVE' ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelected(m);
              setNextStatus('SUSPENDED');
              setReason('');
            }}
          >
            <ShieldAlert className="h-3.5 w-3.5 text-semantic-danger" />
            Suspend
          </Button>
        ) : m.status === 'SUSPENDED' ? (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setSelected(m);
              setNextStatus('ACTIVE');
              setReason('');
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Reactivate
          </Button>
        ) : (
          <span className="text-xs text-brand-muted">Review in Activations</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
            <Users className="h-5 w-5 text-brand-emerald" />
            Member Management ({members.length})
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Inspect all member accounts, multi-plan enrollments, referral links, and account status.
          </p>
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      <Card className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between" padding="sm">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Member ID, name, mobile, email, or city..."
            aria-label="Search members"
            className="min-h-[42px] w-full rounded-control border border-brand-border bg-brand-surface pl-10 pr-4 text-sm text-brand-ink focus:border-brand-emerald"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['ALL', 'ACTIVE', 'PENDING', 'REJECTED', 'SUSPENDED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-cream border border-brand-border text-brand-ink hover:bg-brand-emerald-soft'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </Card>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={members}
          rowKey={(m) => m.userId}
          emptyMessage="No member accounts match the selected filter."
        />
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={nextStatus === 'SUSPENDED' ? 'Suspend Member Account' : 'Reactivate Member Account'}
        subtitle={selected ? `${selected.fullName} (${selected.memberCode})` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button
              variant={nextStatus === 'SUSPENDED' ? 'danger' : 'primary'}
              disabled={statusMutation.isPending || reason.trim().length < 3}
              onClick={() => {
                if (!selected) return;
                statusMutation.mutate({
                  userId: selected.userId,
                  status: nextStatus,
                  reason: reason.trim(),
                });
              }}
            >
              Confirm {nextStatus}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-brand-ink/85">
            {nextStatus === 'SUSPENDED'
              ? 'Suspending immediately revokes all active member sessions and records an audit log entry.'
              : 'Reactivating restores Member Portal login access and records an audit log entry.'}
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="member-status-reason" className="text-xs font-semibold text-brand-ink">
              Mandatory Audit Reason
            </label>
            <textarea
              id="member-status-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Enter reason for status change..."
              className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
