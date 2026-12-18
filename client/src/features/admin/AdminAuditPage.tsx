import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import type { AdminAuditLogView } from '@magizh/shared';
import { fetchAdminAuditLogs } from '../../services/adminApi';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';

export function AdminAuditPage() {
  const [actionFilter, setActionFilter] = useState('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-audit-logs', actionFilter],
    queryFn: () => fetchAdminAuditLogs(actionFilter),
  });

  const logs = data?.logs ?? [];

  const columns: DataColumn<AdminAuditLogView>[] = [
    {
      key: 'time',
      header: 'Timestamp',
      render: (l) => (
        <span className="text-xs text-brand-muted whitespace-nowrap">
          {new Date(l.createdAt).toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'action',
      header: 'Action',
      render: (l) => (
        <span className="font-mono text-xs font-semibold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
          {l.action}
        </span>
      ),
    },
    {
      key: 'entity',
      header: 'Entity',
      render: (l) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink">{l.entityType}</p>
          <p className="font-mono text-brand-muted">{l.entityId}</p>
        </div>
      ),
    },
    {
      key: 'admin',
      header: 'Administrator',
      render: (l) => <span className="text-xs font-medium text-brand-ink">{l.adminName}</span>,
    },
    {
      key: 'reason',
      header: 'Reason / Details',
      render: (l) => <span className="text-xs text-brand-muted">{l.reason ?? '—'}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
            <History className="h-5 w-5 text-brand-emerald" />
            Admin Audit History ({logs.length})
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Immutable, read-only trail of every plan edit/version, approval, rejection, and status
            change.
          </p>
        </div>

        <select
          aria-label="Filter audit logs by action"
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className="min-h-[40px] rounded-control border border-brand-border bg-brand-surface px-3 text-xs font-semibold text-brand-ink"
        >
          <option value="ALL">All Audit Actions</option>
          <option value="PLAN_CREATED">PLAN_CREATED</option>
          <option value="PLAN_VERSION_CREATED">PLAN_VERSION_CREATED</option>
          <option value="PLAN_STATUS_CHANGED">PLAN_STATUS_CHANGED</option>
          <option value="ACTIVATION_REQUEST_APPROVED">ACTIVATION_REQUEST_APPROVED</option>
          <option value="ACTIVATION_REQUEST_REJECTED">ACTIVATION_REQUEST_REJECTED</option>
          <option value="PAYMENT_APPROVED">PAYMENT_APPROVED</option>
          <option value="PAYMENT_REJECTED">PAYMENT_REJECTED</option>
          <option value="REFERRAL_CORRECTED">REFERRAL_CORRECTED</option>
          <option value="SEAT_ALLOCATION_APPROVED">SEAT_ALLOCATION_APPROVED</option>
          <option value="SEAT_ALLOCATION_REJECTED">SEAT_ALLOCATION_REJECTED</option>
          <option value="PLAN_SEAT_LIMIT_UPDATED">PLAN_SEAT_LIMIT_UPDATED</option>
          <option value="MEMBER_STATUS_UPDATED">MEMBER_STATUS_UPDATED</option>
          <option value="SETTINGS_UPDATED">SETTINGS_UPDATED</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={logs}
          rowKey={(l) => l.id}
          emptyMessage="No audit log entries recorded yet."
        />
      )}
    </div>
  );
}
