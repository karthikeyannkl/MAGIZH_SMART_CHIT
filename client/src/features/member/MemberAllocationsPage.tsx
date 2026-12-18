import { type FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, Send, ShieldCheck } from 'lucide-react';
import type { AllocationRecordView, AllocationRequestView } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  fetchMemberAllocations,
  submitMemberAllocationRequest,
} from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberAllocationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['member-allocations'],
    queryFn: fetchMemberAllocations,
  });

  const enrollments = data?.enrollments ?? [];
  const requests = data?.requests ?? [];
  const records = data?.records ?? [];

  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState('');
  const active =
    enrollments.find((e) => e.enrollmentId === selectedEnrollmentId) ?? enrollments[0] ?? null;

  const [requestedMonth, setRequestedMonth] = useState<number>(1);
  const [memberNote, setMemberNote] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (active) {
      setRequestedMonth(active.currentMonth);
    }
  }, [active?.enrollmentId]);

  const mutation = useMutation({
    mutationFn: submitMemberAllocationRequest,
    onSuccess: (res) => {
      setMemberNote('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['member-allocations'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to submit allocation request.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!active) return;
    mutation.mutate({
      enrollmentId: active.enrollmentId,
      requestedMonth,
      memberNote: memberNote.trim() || undefined,
    });
  }

  const selectedMonthInfo = active?.monthOptions.find((m) => m.monthNumber === requestedMonth);

  const requestColumns: DataColumn<AllocationRequestView>[] = [
    {
      key: 'plan',
      header: 'Plan & Month',
      render: (r) => (
        <div>
          <p className="font-semibold text-brand-ink">{r.planName}</p>
          <p className="text-xs text-brand-muted">
            {r.enrollmentCode} · Month {r.requestedMonth}
          </p>
        </div>
      ),
    },
    {
      key: 'prize',
      header: 'Scheduled Prize',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.publishedPrizePaise} className="font-semibold text-brand-emerald" />,
    },
    {
      key: 'status',
      header: 'Request Status',
      align: 'right',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'remarks',
      header: 'Admin Remarks',
      render: (r) => <span className="text-xs text-brand-muted">{r.adminRemarks ?? '—'}</span>,
    },
  ];

  const recordColumns: DataColumn<AllocationRecordView>[] = [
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
      key: 'plan',
      header: 'Plan & Month',
      render: (r) => (
        <div>
          <p className="font-semibold text-brand-ink">{r.planName}</p>
          <p className="text-xs text-brand-muted">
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
          {new Date(r.allocatedAt).toLocaleDateString('en-IN')}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
          <Award className="h-5 w-5 text-brand-emerald" />
          Seat / Prize Allocation
        </h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Check per-plan eligibility against published plan rules, submit an allocation request, and
          track official Admin allocation history.
        </p>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {isLoading ? (
        <div className="h-52 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : !active ? (
        <Alert tone="info">No active chit plan enrollments found on your account.</Alert>
      ) : (
        <Card className="space-y-5">
          <h3 className="text-base font-bold text-brand-ink">
            Eligibility &amp; Allocation Request
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="alloc-enrollment" className="text-sm font-medium text-brand-ink">
                Select Chit Plan Enrollment
              </label>
              <select
                id="alloc-enrollment"
                value={active.enrollmentId}
                onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
              >
                {enrollments.map((enr) => (
                  <option key={enr.enrollmentId} value={enr.enrollmentId}>
                    {enr.planName} ({enr.enrollmentCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="alloc-month" className="text-sm font-medium text-brand-ink">
                Requested Allocation Month
              </label>
              <select
                id="alloc-month"
                value={requestedMonth}
                onChange={(e) => setRequestedMonth(Number(e.target.value))}
                className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
              >
                {active.monthOptions.map((m) => (
                  <option key={m.monthNumber} value={m.monthNumber}>
                    Month {m.monthNumber} — Published Prize ₹
                    {(m.prizePaise / 100).toLocaleString('en-IN')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Eligibility Snapshot */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4 text-xs">
            <div>
              <p className="text-brand-muted">Verified Paid Months</p>
              <p className="mt-1 text-base font-bold text-brand-ink">
                {active.eligibility.approvedMonthsPaidCount} / {active.durationMonths}
              </p>
            </div>
            <div>
              <p className="text-brand-muted">Approved Contributions</p>
              <p className="mt-1 text-base font-bold text-brand-emerald">
                <CurrencyDisplay paise={active.eligibility.totalApprovedPaidPaise} />
              </p>
            </div>
            <div>
              <p className="text-brand-muted">Plan Seat Capacity</p>
              <p className="mt-1 text-base font-bold text-brand-ink">
                {active.eligibility.planUsedSeats} / {active.eligibility.planMaxSeats} used
              </p>
            </div>
            <div>
              <p className="text-brand-muted">Selected Month Prize</p>
              <p className="mt-1 text-base font-bold text-brand-forest">
                <CurrencyDisplay paise={selectedMonthInfo?.prizePaise ?? 0} />
              </p>
            </div>
          </div>

          {/* Published Plan Allocation Rules */}
          {active.publishedAllocationRules.length > 0 && (
            <div className="rounded-control border border-brand-border bg-brand-surface p-3.5 space-y-1.5 text-xs">
              <p className="font-semibold text-brand-ink flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-emerald" />
                Published Plan Allocation &amp; Eligibility Rules
              </p>
              <ul className="space-y-1 text-brand-muted">
                {[...active.publishedAllocationRules, ...active.publishedEligibilityRules].map(
                  (rule) => (
                    <li key={rule} className="flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-emerald mt-0.5" />
                      <span>{rule}</span>
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}

          {active.blockReason ? (
            <Alert tone="warning" title="Allocation Request Unavailable">
              {active.blockReason}
            </Alert>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="alloc-note" className="text-xs font-semibold text-brand-ink">
                  Request Note (Optional)
                </label>
                <textarea
                  id="alloc-note"
                  rows={2}
                  value={memberNote}
                  onChange={(e) => setMemberNote(e.target.value)}
                  placeholder="Optional note for Administrator review..."
                  className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
                />
              </div>

              <Button type="submit" variant="cta" disabled={mutation.isPending}>
                <Send className="h-4 w-4" />
                {mutation.isPending ? 'Submitting...' : 'Submit Seat / Prize Allocation Request'}
              </Button>
            </form>
          )}
        </Card>
      )}

      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">My Allocation Requests</h3>
        <DataTable
          columns={requestColumns}
          data={requests}
          rowKey={(r) => r.id}
          emptyMessage="No seat or prize allocation requests submitted yet."
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">Finalized Allocation History</h3>
        <DataTable
          columns={recordColumns}
          data={records}
          rowKey={(r) => r.id}
          emptyMessage="No finalized seat or prize allocations recorded yet."
        />
      </section>
    </div>
  );
}
