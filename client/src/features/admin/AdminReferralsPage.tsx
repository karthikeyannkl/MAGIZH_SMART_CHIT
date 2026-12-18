import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, Users } from 'lucide-react';
import type { AdminReferralTreeItem } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { correctAdminReferral, fetchAdminReferrals } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminReferralsPage() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<AdminReferralTreeItem | null>(null);
  const [newReferrerCode, setNewReferrerCode] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading } = useQuery({
    queryKey: ['admin-referrals'],
    queryFn: fetchAdminReferrals,
  });

  const correctMutation = useMutation({
    mutationFn: (vars: { memberId: string; newReferrerMemberCode: string; reason: string }) =>
      correctAdminReferral(vars.memberId, {
        newReferrerMemberCode: vars.newReferrerMemberCode,
        reason: vars.reason,
      }),
    onSuccess: (res) => {
      setSelected(null);
      setNewReferrerCode('');
      setReason('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-referrals'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update referral parent.',
      });
    },
  });

  const referrals = data?.referrals ?? [];

  const columns: DataColumn<AdminReferralTreeItem>[] = [
    {
      key: 'referred',
      header: 'Referred Member',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-bold text-brand-emerald">{r.referredMemberCode}</span>
          <p className="font-semibold text-brand-ink">{r.referredMemberName}</p>
        </div>
      ),
    },
    {
      key: 'referrer',
      header: 'Referring Leader',
      render: (r) => (
        <div>
          <span className="font-mono text-xs font-bold text-brand-forest">{r.referrerMemberCode}</span>
          <p className="font-semibold text-brand-ink">{r.referrerMemberName}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <StatusBadge
          status={r.referredMemberStatus === 'ACTIVE' ? 'ACTIVE' : 'PENDING'}
          labelOverride={r.referredMemberStatus}
        />
      ),
    },
    {
      key: 'payments',
      header: 'Approved Payments',
      align: 'right',
      render: (r) => <span className="font-semibold">{r.approvedPaymentsCount}</span>,
    },
    {
      key: 'comm',
      header: 'Commission Generated',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay
          paise={r.totalCommissionGeneratedPaise}
          className="font-bold text-brand-emerald"
        />
      ),
    },
    {
      key: 'action',
      header: 'Action',
      align: 'right',
      render: (r) => (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            setSelected(r);
            setNewReferrerCode(r.referrerMemberCode);
            setReason('');
          }}
        >
          <Edit3 className="h-3.5 w-3.5" />
          Correct
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
          <Users className="h-5 w-5 text-brand-emerald" />
          Referral Management ({referrals.length})
        </h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Permanent member-to-member referral relationships. Post-approval corrections require a
          mandatory Admin audit reason and strictly block self-referral.
        </p>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={referrals}
          rowKey={(r) => r.relationshipId}
          emptyMessage="No referral relationships recorded yet."
        />
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Audited Referral Parent Correction"
        subtitle={
          selected
            ? `Member: ${selected.referredMemberName} (${selected.referredMemberCode})`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={
                correctMutation.isPending ||
                newReferrerCode.trim().length < 3 ||
                reason.trim().length < 5
              }
              onClick={() => {
                if (!selected) return;
                correctMutation.mutate({
                  memberId: selected.referredMemberId,
                  newReferrerMemberCode: newReferrerCode.trim().toUpperCase(),
                  reason: reason.trim(),
                });
              }}
            >
              {correctMutation.isPending ? 'Saving...' : 'Save Audited Correction'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="New Referring Member ID / Referral ID"
            required
            value={newReferrerCode}
            onChange={(e) => setNewReferrerCode(e.target.value.toUpperCase())}
            placeholder="e.g., MG000001"
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ref-correct-reason" className="text-xs font-semibold text-brand-ink">
              Mandatory Audit Reason (min 5 characters)
            </label>
            <textarea
              id="ref-correct-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Document why this referral link is being corrected..."
              className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
