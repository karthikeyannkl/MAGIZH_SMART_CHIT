import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, Eye, Search, XCircle } from 'lucide-react';
import { paiseToRupees, type AdminPaymentSubmissionView } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  approveAdminPayment,
  fetchAdminPaymentSubmissions,
  getAdminPaymentProofUrl,
  rejectAdminPayment,
} from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminPaymentsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>(
    'PENDING',
  );
  const [search, setSearch] = useState('');
  const [proofItem, setProofItem] = useState<AdminPaymentSubmissionView | null>(null);
  const [reviewItem, setReviewItem] = useState<AdminPaymentSubmissionView | null>(null);
  const [reviewMode, setReviewMode] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [verifiedRupees, setVerifiedRupees] = useState('');
  const [adminRemarks, setAdminRemarks] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading } = useQuery({
    queryKey: ['admin-payment-submissions', statusFilter, search],
    queryFn: () => fetchAdminPaymentSubmissions({ status: statusFilter, search }),
  });

  const reviewMutation = useMutation({
    mutationFn: async (vars: {
      id: string;
      mode: 'APPROVE' | 'REJECT';
      approvedAmountRupees?: number;
      remarks: string;
    }) => {
      if (vars.mode === 'APPROVE') {
        return approveAdminPayment(vars.id, {
          approvedAmountRupees: vars.approvedAmountRupees,
          adminRemarks: vars.remarks || undefined,
          idempotencyKey: `approve_${vars.id}`,
        });
      }
      return rejectAdminPayment(vars.id, { adminRemarks: vars.remarks });
    },
    onSuccess: (res) => {
      setReviewItem(null);
      setReviewMode(null);
      setAdminRemarks('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-payment-submissions'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save payment review.',
      });
    },
  });

  const submissions = data?.submissions ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-brand-emerald" />
            Payment Verification Queue ({submissions.length})
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Inspect uploaded UPI screenshots and UTR references before approving. Official ledgers
            update atomically and idempotently only upon approval.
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

      <Card padding="sm">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by UTR, Member ID, name, or plan..."
            aria-label="Search payment submissions"
            className="min-h-[42px] w-full rounded-control border border-brand-border bg-brand-surface pl-10 pr-4 text-sm text-brand-ink focus:border-brand-emerald"
          />
        </div>
      </Card>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : submissions.length === 0 ? (
        <Card className="text-center py-10">
          <p className="text-sm text-brand-muted">
            No payment submissions under filter <strong>{statusFilter}</strong>.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {submissions.map((item) => (
            <Card key={item.id} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
                      {item.memberCode}
                    </span>
                    <StatusBadge status={item.status} />
                    <span className="font-mono text-xs text-brand-muted">
                      UTR: <strong className="text-brand-ink">{item.utrNumber}</strong>
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-brand-ink">
                    {item.memberName} · {item.planName} (Month {item.installmentMonth})
                  </h3>
                  <p className="text-xs text-brand-muted">
                    {item.enrollmentCode} · {item.memberMobile} · Submitted{' '}
                    {new Date(item.submittedAt).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-control border border-brand-border bg-brand-cream/70 px-3.5 py-2.5 text-xs shrink-0">
                  <div>
                    <p className="text-brand-muted">Submitted</p>
                    <p className="text-base font-bold text-brand-ink mt-0.5">
                      <CurrencyDisplay paise={item.submittedAmountPaise} />
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Scheduled</p>
                    <p className="text-base font-bold text-brand-emerald mt-0.5">
                      <CurrencyDisplay paise={item.scheduledInstallmentPaise} />
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-brand-border pt-3">
                <div className="text-xs text-brand-muted">
                  {item.approvedAmountPaise !== null && (
                    <span className="font-semibold text-brand-emerald mr-3">
                      Credited: <CurrencyDisplay paise={item.approvedAmountPaise} />
                    </span>
                  )}
                  {item.adminRemarks && (
                    <span>
                      Remarks: <strong className="text-brand-ink">{item.adminRemarks}</strong>
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setProofItem(item)}>
                    <Eye className="h-4 w-4" />
                    View Screenshot
                  </Button>

                  {item.status === 'PENDING' && (
                    <>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setReviewItem(item);
                          setReviewMode('APPROVE');
                          setVerifiedRupees(String(paiseToRupees(item.submittedAmountPaise)));
                          setAdminRemarks('');
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setReviewItem(item);
                          setReviewMode('REJECT');
                          setAdminRemarks('');
                        }}
                      >
                        <XCircle className="h-4 w-4" />
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Private Screenshot Viewer Modal */}
      <Modal
        open={Boolean(proofItem)}
        onClose={() => setProofItem(null)}
        size="lg"
        title={proofItem ? `UPI Proof — UTR ${proofItem.utrNumber}` : 'UPI Proof'}
        subtitle={
          proofItem
            ? `${proofItem.memberName} (${proofItem.memberCode}) · ${proofItem.planName} · Month ${proofItem.installmentMonth}`
            : undefined
        }
      >
        {proofItem && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-brand-cream/70 border border-brand-border px-3.5 py-2 text-xs">
              <span>
                Submitted Amount:{' '}
                <strong className="text-brand-ink">
                  <CurrencyDisplay paise={proofItem.submittedAmountPaise} />
                </strong>
              </span>
              <span>
                Scheduled Amount:{' '}
                <strong className="text-brand-emerald">
                  <CurrencyDisplay paise={proofItem.scheduledInstallmentPaise} />
                </strong>
              </span>
            </div>
            {proofItem.proofMimeType === 'application/pdf' ? (
              <iframe
                title="Payment Proof PDF"
                src={getAdminPaymentProofUrl(proofItem.id)}
                className="h-[60vh] w-full rounded-control border border-brand-border"
              />
            ) : (
              <img
                src={getAdminPaymentProofUrl(proofItem.id)}
                alt={`Uploaded screenshot for UTR ${proofItem.utrNumber}`}
                className="max-h-[65vh] w-full rounded-control border border-brand-border bg-brand-cream/30 object-contain"
              />
            )}
          </div>
        )}
      </Modal>

      {/* Approve / Reject Confirmation Modal */}
      <Modal
        open={Boolean(reviewItem && reviewMode)}
        onClose={() => {
          setReviewItem(null);
          setReviewMode(null);
        }}
        title={
          reviewMode === 'APPROVE'
            ? 'Approve Payment & Credit Ledger'
            : 'Reject Payment Submission'
        }
        subtitle={
          reviewItem
            ? `${reviewItem.memberName} (${reviewItem.memberCode}) · UTR ${reviewItem.utrNumber}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setReviewItem(null);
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
                if (!reviewItem || !reviewMode) return;
                reviewMutation.mutate({
                  id: reviewItem.id,
                  mode: reviewMode,
                  approvedAmountRupees:
                    reviewMode === 'APPROVE' ? Number(verifiedRupees) : undefined,
                  remarks: adminRemarks.trim(),
                });
              }}
            >
              {reviewMutation.isPending
                ? 'Processing...'
                : reviewMode === 'APPROVE'
                  ? 'Confirm & Credit Official Ledger'
                  : 'Confirm Rejection'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {reviewMode === 'APPROVE' ? (
            <>
              <p className="text-sm text-brand-ink/85">
                Approving atomically writes an immutable Payment Ledger entry, recalculates the
                member’s outstanding balance, and logs this verification in Admin Audit History.
              </p>
              <Input
                label="Verified Approved Amount (₹)"
                type="number"
                min={1}
                step="0.01"
                required
                value={verifiedRupees}
                onChange={(e) => setVerifiedRupees(e.target.value)}
              />
            </>
          ) : (
            <p className="text-sm text-brand-ink/85">
              Rejecting creates <strong>zero</strong> payment ledger or commission entries and
              notifies the member with your remarks below.
            </p>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="payment-review-remarks" className="text-xs font-semibold text-brand-ink">
              Admin Remarks {reviewMode === 'REJECT' ? '(Required)' : '(Optional)'}
            </label>
            <textarea
              id="payment-review-remarks"
              rows={3}
              value={adminRemarks}
              onChange={(e) => setAdminRemarks(e.target.value)}
              placeholder={
                reviewMode === 'APPROVE'
                  ? 'e.g., UTR matched with bank statement'
                  : 'e.g., Screenshot unclear / UTR not found in bank statement'
              }
              className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
