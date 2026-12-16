import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, LogOut, ShieldCheck, XCircle } from 'lucide-react';
import type { AdminActivationRequestItem } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  adminLogout,
  approveAdminActivationRequest,
  fetchAdminActivationRequests,
  fetchAdminSession,
  rejectAdminActivationRequest,
} from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';

export function AdminActivationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL'>('PENDING');
  const [selectedReq, setSelectedReq] = useState<AdminActivationRequestItem | null>(null);
  const [decisionMode, setDecisionMode] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [adminNote, setAdminNote] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const {
    data: sessionData,
    isLoading: authLoading,
    isError: authError,
  } = useQuery({
    queryKey: ['admin-session'],
    queryFn: fetchAdminSession,
    retry: false,
  });

  const { data: requestsData, isLoading: listLoading } = useQuery({
    queryKey: ['admin-activation-requests', statusFilter],
    queryFn: () => fetchAdminActivationRequests(statusFilter),
    enabled: Boolean(sessionData?.admin),
  });

  const reviewMutation = useMutation({
    mutationFn: async (vars: { id: string; mode: 'APPROVE' | 'REJECT'; note: string }) => {
      if (vars.mode === 'APPROVE') {
        return approveAdminActivationRequest(vars.id, { adminNote: vars.note || undefined });
      }
      return rejectAdminActivationRequest(vars.id, { adminNote: vars.note || undefined });
    },
    onSuccess: (res, vars) => {
      setSelectedReq(null);
      setDecisionMode(null);
      setAdminNote('');
      setFeedback({
        tone: 'success',
        text:
          vars.mode === 'APPROVE'
            ? `Activation request approved (${'enrollmentCode' in res ? res.enrollmentCode : res.requestId}). Member account is now ACTIVE and logged in audit history.`
            : `Activation request rejected and recorded in audit history.`,
      });
      void queryClient.invalidateQueries({ queryKey: ['admin-activation-requests'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save review decision.',
      });
    },
  });

  if (authLoading) {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center p-6">
        <p className="text-sm text-brand-muted">Verifying administrator session...</p>
      </div>
    );
  }

  if (authError || !sessionData?.admin) {
    navigate('/admin/login', { replace: true });
    return null;
  }

  const { admin } = sessionData;
  const requests = requestsData?.requests ?? [];

  async function handleLogout() {
    await adminLogout();
    queryClient.removeQueries({ queryKey: ['admin-session'] });
    navigate('/admin/login', { replace: true });
  }

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald text-brand-gold">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold truncate">
                MAGIZH SMART CHIT · Admin Portal
              </p>
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Plan Activation Requests
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-white/75">{admin.email}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleLogout}
              className="bg-brand-forest-light text-white border-white/20 hover:bg-brand-emerald"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-brand-emerald" />
              Applicant Approval Queue
            </h2>
            <p className="text-xs sm:text-sm text-brand-muted">
              Only approved applicants gain Member Portal login and an active plan enrollment.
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

        {listLoading ? (
          <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        ) : requests.length === 0 ? (
          <Card className="text-center py-10">
            <p className="text-sm text-brand-muted">
              No activation requests found under filter <strong>{statusFilter}</strong>.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {requests.map((item) => (
              <Card key={item.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
                        {item.applicant.memberCode}
                      </span>
                      <StatusBadge status={item.status} />
                      <span className="text-xs text-brand-muted">
                        Account: <strong>{item.applicant.accountStatus}</strong>
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-brand-ink">{item.applicant.fullName}</h3>
                    <p className="text-xs sm:text-sm text-brand-muted">
                      {item.applicant.mobile} · {item.applicant.email} · {item.applicant.townCity}
                    </p>
                  </div>

                  <div className="text-left sm:text-right text-xs text-brand-muted space-y-0.5">
                    <p className="font-semibold text-brand-ink">{item.plan.name}</p>
                    <p>
                      {item.plan.planCode} · {item.plan.durationMonths} Months · v
                      {item.plan.versionNumber}
                    </p>
                    <p>Submitted: {new Date(item.createdAt).toLocaleString('en-IN')}</p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-brand-border pt-3 text-xs">
                  <div>
                    <span className="text-brand-muted">Referral ID: </span>
                    {item.referral.submittedCode ? (
                      <span className="font-semibold text-brand-ink">
                        {item.referral.submittedCode}
                        {item.referral.resolvedReferrerName
                          ? ` (${item.referral.resolvedReferrerName})`
                          : ''}
                      </span>
                    ) : (
                      <span className="text-brand-muted">None provided</span>
                    )}
                    {item.adminNote && (
                      <p className="mt-1 text-brand-ink/80">
                        <span className="font-semibold">Admin Note:</span> {item.adminNote}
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
                          setDecisionMode('APPROVE');
                          setAdminNote('');
                        }}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Approve
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setSelectedReq(item);
                          setDecisionMode('REJECT');
                          setAdminNote('');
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
      </main>

      <Modal
        open={Boolean(selectedReq && decisionMode)}
        onClose={() => {
          setSelectedReq(null);
          setDecisionMode(null);
        }}
        title={
          decisionMode === 'APPROVE'
            ? 'Approve Activation Request'
            : 'Reject Activation Request'
        }
        subtitle={
          selectedReq
            ? `${selectedReq.applicant.fullName} (${selectedReq.applicant.memberCode}) · ${selectedReq.plan.name}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setSelectedReq(null);
                setDecisionMode(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={decisionMode === 'APPROVE' ? 'primary' : 'danger'}
              disabled={reviewMutation.isPending}
              onClick={() => {
                if (!selectedReq || !decisionMode) return;
                reviewMutation.mutate({
                  id: selectedReq.id,
                  mode: decisionMode,
                  note: adminNote,
                });
              }}
            >
              {reviewMutation.isPending
                ? 'Saving...'
                : decisionMode === 'APPROVE'
                  ? 'Confirm Approval'
                  : 'Confirm Rejection'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-brand-ink/85">
            {decisionMode === 'APPROVE'
              ? 'Approving activates the member account, unlocks Member Portal login, creates an active plan enrollment, and records an immutable audit log entry.'
              : 'Rejecting blocks Member Portal login for pending applicants and records your remarks in the immutable audit log.'}
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="admin-decision-note" className="text-xs font-semibold text-brand-ink">
              Internal Admin Note (Optional)
            </label>
            <textarea
              id="admin-decision-note"
              rows={3}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Add verification note or rejection reason..."
              className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
