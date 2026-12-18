import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, Settings2, XCircle } from 'lucide-react';
import type {
  AdminPlanSeatCapacityView,
  AllocationRecordView,
  AllocationRequestView,
} from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  approveAdminAllocation,
  fetchAdminAllocations,
  rejectAdminAllocation,
  updateAdminPlanSeatLimit,
} from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminAllocationsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>(
    'PENDING',
  );
  const [selectedReq, setSelectedReq] = useState<AllocationRequestView | null>(null);
  const [reviewMode, setReviewMode] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [seatNumberInput, setSeatNumberInput] = useState('');
  const [adminRemarks, setAdminRemarks] = useState('');

  const [seatEditPlan, setSeatEditPlan] = useState<AdminPlanSeatCapacityView | null>(null);
  const [newMaxSeats, setNewMaxSeats] = useState('');
  const [seatReason, setSeatReason] = useState('');

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading } = useQuery({
    queryKey: ['admin-allocations', statusFilter],
    queryFn: () => fetchAdminAllocations(statusFilter),
  });

  const reviewMutation = useMutation({
    mutationFn: async (vars: {
      id: string;
      mode: 'APPROVE' | 'REJECT';
      seatNumber?: number;
      remarks: string;
    }) => {
      if (vars.mode === 'APPROVE') {
        return approveAdminAllocation(vars.id, {
          seatNumber: vars.seatNumber,
          adminRemarks: vars.remarks || undefined,
        });
      }
      return rejectAdminAllocation(vars.id, { adminRemarks: vars.remarks });
    },
    onSuccess: (res) => {
      setSelectedReq(null);
      setReviewMode(null);
      setSeatNumberInput('');
      setAdminRemarks('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save allocation decision.',
      });
    },
  });

  const seatLimitMutation = useMutation({
    mutationFn: (vars: { planId: string; maxSeats: number; reason: string }) =>
      updateAdminPlanSeatLimit(vars.planId, { maxSeats: vars.maxSeats, reason: vars.reason }),
    onSuccess: (res) => {
      setSeatEditPlan(null);
      setSeatReason('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-allocations'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update seat limit.',
      });
    },
  });

  const capacities = data?.seatCapacities ?? [];
  const requests = data?.requests ?? [];
  const records = data?.records ?? [];

  const historyColumns: DataColumn<AllocationRecordView>[] = [
    {
      key: 'seat',
      header: 'Seat #',
      render: (r) => (
        <span className="font-mono font-bold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
          Seat #{r.seatNumber}
        </span>
      ),
    },
    {
      key: 'member',
      header: 'Member',
      render: (r) => (
        <div className="text-xs">
          <span className="font-mono font-bold text-brand-forest">{r.memberCode}</span>
          <p className="font-semibold text-brand-ink">{r.memberName}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan & Month',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink">{r.planName}</p>
          <p className="text-brand-muted">
            {r.enrollmentCode} · Month {r.allocatedMonth}
          </p>
        </div>
      ),
    },
    {
      key: 'prize',
      header: 'Published Prize',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.prizePaise} className="font-bold text-brand-emerald" />,
    },
    {
      key: 'date',
      header: 'Allocated On',
      align: 'right',
      render: (r) => (
        <span className="text-xs text-brand-muted">
          {new Date(r.allocatedAt).toLocaleString('en-IN')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
            <Award className="h-5 w-5 text-brand-emerald" />
            Seat / Prize Allocation Management
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Configure plan seat limits, review member requests against published plan terms, and
            maintain immutable allocation history.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap shrink-0 gap-1.5">
          {(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                statusFilter === tab
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-surface border border-brand-border text-brand-ink hover:bg-brand-emerald-soft'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {/* Seat Limit Configuration Strip */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-muted">
          Plan Seat Limits &amp; Capacity
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {capacities.map((cap) => (
            <Card key={cap.planId} padding="sm" className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-brand-emerald font-semibold">{cap.planCode}</p>
                <p className="text-sm font-bold text-brand-ink truncate">{cap.planName}</p>
                <p className="text-xs text-brand-muted mt-0.5">
                  Allocated: <strong>{cap.allocatedSeats} / {cap.maxSeats}</strong> · Pending:{' '}
                  {cap.pendingRequests}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSeatEditPlan(cap);
                  setNewMaxSeats(String(cap.maxSeats));
                  setSeatReason('');
                }}
              >
                <Settings2 className="h-3.5 w-3.5" />
                Limit
              </Button>
            </Card>
          ))}
        </div>
      </section>

      {/* Allocation Requests Queue */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">
          Member Allocation Requests ({requests.length})
        </h3>
        {isLoading ? (
          <div className="h-44 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        ) : requests.length === 0 ? (
          <Card className="text-center py-8 text-sm text-brand-muted">
            No seat/prize allocation requests under filter <strong>{statusFilter}</strong>.
          </Card>
        ) : (
          <div className="space-y-4">
            {requests.map((item) => (
              <Card key={item.id} className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
                        {item.memberCode}
                      </span>
                      <StatusBadge status={item.status} />
                      <span className="text-xs text-brand-muted">{item.enrollmentCode}</span>
                    </div>
                    <h4 className="text-base font-bold text-brand-ink">
                      {item.memberName} · {item.planName} (Month {item.requestedMonth})
                    </h4>
                    <p className="text-xs text-brand-muted">
                      Verified Paid Months: <strong>{item.eligibilitySnapshot.approvedMonthsPaidCount}</strong> ·
                      Approved Total:{' '}
                      <CurrencyDisplay
                        paise={item.eligibilitySnapshot.totalApprovedPaidPaise}
                        className="font-semibold text-brand-ink"
                      />
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <p className="text-xs text-brand-muted">Published Scheduled Prize</p>
                    <p className="text-lg font-bold text-brand-emerald">
                      <CurrencyDisplay paise={item.publishedPrizePaise} />
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-brand-border pt-3 text-xs">
                  <div className="text-brand-muted">
                    {item.memberNote && <p>Member Note: {item.memberNote}</p>}
                    {item.adminRemarks && (
                      <p className="text-brand-ink">
                        <strong>Admin Remarks:</strong> {item.adminRemarks}
                      </p>
                    )}
                  </div>

                  {item.status === 'PENDING' && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setSelectedReq(item);
                          setReviewMode('APPROVE');
                          setSeatNumberInput('');
                          setAdminRemarks('');
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve Allocation
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setSelectedReq(item);
                          setReviewMode('REJECT');
                          setAdminRemarks('');
                        }}
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Allocation History */}
      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">
          Immutable Allocation History ({records.length})
        </h3>
        <DataTable
          columns={historyColumns}
          data={records}
          rowKey={(r) => r.id}
          emptyMessage="No finalized seat allocations yet."
        />
      </section>

      {/* Approve / Reject Modal */}
      <Modal
        open={Boolean(selectedReq && reviewMode)}
        onClose={() => {
          setSelectedReq(null);
          setReviewMode(null);
        }}
        title={
          reviewMode === 'APPROVE'
            ? 'Approve Seat / Prize Allocation'
            : 'Reject Allocation Request'
        }
        subtitle={
          selectedReq
            ? `${selectedReq.memberName} (${selectedReq.memberCode}) · ${selectedReq.planName} Month ${selectedReq.requestedMonth}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setSelectedReq(null);
                setReviewMode(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={reviewMode === 'APPROVE' ? 'primary' : 'danger'}
              disabled={
                reviewMutation.isPending ||
                (reviewMode === 'REJECT' && adminRemarks.trim().length < 3)
              }
              onClick={() => {
                if (!selectedReq || !reviewMode) return;
                reviewMutation.mutate({
                  id: selectedReq.id,
                  mode: reviewMode,
                  seatNumber: seatNumberInput ? Number(seatNumberInput) : undefined,
                  remarks: adminRemarks.trim(),
                });
              }}
            >
              {reviewMutation.isPending
                ? 'Saving...'
                : reviewMode === 'APPROVE'
                  ? 'Confirm Seat Allocation'
                  : 'Confirm Rejection'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {reviewMode === 'APPROVE' && (
            <Input
              label="Seat Number (Optional — leave blank for next sequential seat)"
              type="number"
              min={1}
              value={seatNumberInput}
              onChange={(e) => setSeatNumberInput(e.target.value)}
              placeholder="Auto-assign next available seat #"
            />
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="alloc-admin-remarks" className="text-xs font-semibold text-brand-ink">
              Admin Remarks {reviewMode === 'REJECT' ? '(Required)' : '(Optional)'}
            </label>
            <textarea
              id="alloc-admin-remarks"
              rows={3}
              value={adminRemarks}
              onChange={(e) => setAdminRemarks(e.target.value)}
              placeholder="Document verification decision..."
              className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
            />
          </div>
        </div>
      </Modal>

      {/* Seat Limit Edit Modal */}
      <Modal
        open={Boolean(seatEditPlan)}
        onClose={() => setSeatEditPlan(null)}
        title="Configure Plan Seat Limit"
        subtitle={seatEditPlan ? `${seatEditPlan.planName} (${seatEditPlan.planCode})` : undefined}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSeatEditPlan(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={seatLimitMutation.isPending || seatReason.trim().length < 5}
              onClick={() => {
                if (!seatEditPlan) return;
                seatLimitMutation.mutate({
                  planId: seatEditPlan.planId,
                  maxSeats: Number(newMaxSeats),
                  reason: seatReason.trim(),
                });
              }}
            >
              Save Seat Limit
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Maximum Seats"
            type="number"
            min={seatEditPlan?.allocatedSeats || 1}
            max={500}
            required
            value={newMaxSeats}
            onChange={(e) => setNewMaxSeats(e.target.value)}
            hint={`Currently allocated: ${seatEditPlan?.allocatedSeats ?? 0}`}
          />
          <Input
            label="Audit Reason (min 5 characters)"
            required
            value={seatReason}
            onChange={(e) => setSeatReason(e.target.value)}
            placeholder="e.g., Expanded seat capacity for approved applicants"
          />
        </div>
      </Modal>
    </div>
  );
}
