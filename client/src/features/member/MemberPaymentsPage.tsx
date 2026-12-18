import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  Copy,
  ExternalLink,
  Image as ImageIcon,
  ShieldAlert,
  UploadCloud,
} from 'lucide-react';
import { paiseToRupees, utrNumberSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  fetchMemberPlans,
  fetchMemberUpiContext,
  submitMemberPaymentProof,
} from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

function createClientIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `pay_${crypto.randomUUID()}`;
  }
  return `pay_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Complete Member Manual UPI Payment & Screenshot Proof Submission (Blueprint Part 7 & Part 11).
 * 1. Select active plan & month
 * 2. View separated Original Installment, Commission Deduction, Net Amount Due
 * 3. Enter intended payment amount & review
 * 4. Click Pay Now (launches UPI manually — ZERO auto-debit, does NOT confirm payment)
 * 5. Upload actual screenshot + enter UTR -> submits PENDING for Admin verification
 */
export function MemberPaymentsPage() {
  const queryClient = useQueryClient();
  const { data: plansData, isLoading } = useQuery({
    queryKey: ['member-plans'],
    queryFn: fetchMemberPlans,
  });

  const activeEnrollments = (plansData?.enrollments ?? []).filter((e) => e.status === 'ACTIVE');
  const [selectedEnrollmentId, setSelectedEnrollmentId] = useState<string>('');
  const activeEnrollment =
    activeEnrollments.find((e) => e.id === selectedEnrollmentId) ?? activeEnrollments[0] ?? null;

  const [installmentMonth, setInstallmentMonth] = useState<number>(1);
  const [amountRupees, setAmountRupees] = useState<string>('');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(createClientIdempotencyKey);
  const [upiLaunched, setUpiLaunched] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!activeEnrollment) return;
    setInstallmentMonth(activeEnrollment.currentMonth);
    setAmountRupees(String(paiseToRupees(activeEnrollment.currentMonthInstallmentPaise)));
  }, [activeEnrollment?.id]);

  const { data: upiData } = useQuery({
    queryKey: ['member-upi-context', activeEnrollment?.id],
    queryFn: () => fetchMemberUpiContext(activeEnrollment!.id),
    enabled: Boolean(activeEnrollment?.id),
  });

  useEffect(() => {
    if (upiData?.upiContext) {
      setAmountRupees(String(paiseToRupees(upiData.upiContext.netAmountDuePaise)));
    }
  }, [upiData?.upiContext?.enrollmentId, upiData?.upiContext?.netAmountDuePaise]);

  useEffect(() => {
    return () => {
      if (proofPreviewUrl) URL.revokeObjectURL(proofPreviewUrl);
    };
  }, [proofPreviewUrl]);

  const submitMutation = useMutation({
    mutationFn: submitMemberPaymentProof,
    onSuccess: (res) => {
      setSuccessMsg(res.message);
      setErrorMsg(null);
      setUtrNumber('');
      setProofFile(null);
      if (proofPreviewUrl) {
        URL.revokeObjectURL(proofPreviewUrl);
        setProofPreviewUrl(null);
      }
      setIdempotencyKey(createClientIdempotencyKey());
      void queryClient.invalidateQueries({ queryKey: ['member-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['member-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['member-payment-history'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to submit payment proof.');
    },
  });

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setErrorMsg(null);
    if (proofPreviewUrl) {
      URL.revokeObjectURL(proofPreviewUrl);
      setProofPreviewUrl(null);
    }
    if (!file) {
      setProofFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Screenshot file must be 5 MB or smaller.');
      setProofFile(null);
      return;
    }
    setProofFile(file);
    if (file.type.startsWith('image/')) {
      setProofPreviewUrl(URL.createObjectURL(file));
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!activeEnrollment) return;
    const numericAmount = Number(amountRupees);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setErrorMsg('Enter a valid payment amount greater than ₹0.');
      return;
    }
    const utrCheck = utrNumberSchema.safeParse(utrNumber);
    if (!utrCheck.success) {
      setErrorMsg(utrCheck.error.issues[0]?.message ?? 'Enter a valid UTR reference.');
      return;
    }
    if (!proofFile) {
      setErrorMsg('Please upload your actual UPI payment screenshot (PNG, JPG, WebP, or PDF).');
      return;
    }

    submitMutation.mutate({
      enrollmentId: activeEnrollment.id,
      installmentMonth,
      amountRupees: numericAmount,
      utrNumber: utrCheck.data,
      idempotencyKey,
      proofFile,
    });
  }

  const upiContext = upiData?.upiContext;
  const numericAmount = Number(amountRupees) > 0 ? Number(amountRupees) : 0;
  const upiDeepLink = upiContext
    ? `upi://pay?pa=${encodeURIComponent(upiContext.upiId)}&pn=${encodeURIComponent(upiContext.payeeName)}&am=${encodeURIComponent(String(numericAmount))}&cu=INR&tn=${encodeURIComponent(`${upiContext.enrollmentCode}-M${installmentMonth}`)}`
    : '#';

  async function handleCopyUpi() {
    if (!upiContext) return;
    try {
      await navigator.clipboard.writeText(upiContext.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      setCopiedUpi(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Monthly Payments (Manual UPI)</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Complete payment manually in your UPI app, then upload your actual payment screenshot and
          UTR for Admin verification.
        </p>
      </div>

      {isLoading ? (
        <div className="h-56 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : !activeEnrollment ? (
        <Alert tone="info">
          No active chit plans available for payment. Visit{' '}
          <Link to="/member/plans" className="font-semibold text-brand-emerald underline">
            My Chit Plans
          </Link>
          .
        </Alert>
      ) : (
        <>
          {successMsg && (
            <Alert tone="success" title="Payment Submitted for Admin Verification">
              <p>{successMsg}</p>
              <Link
                to="/member/payment-history"
                className="inline-block mt-2 text-xs font-semibold text-brand-emerald underline"
              >
                Track Status in Payment History →
              </Link>
            </Alert>
          )}
          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          {/* Step 1 & 2: Select Plan, Month & Enter Intended Amount */}
          <Card className="space-y-5">
            <h3 className="text-base font-bold text-brand-ink">
              Step 1 — Select Plan &amp; Review Amount
            </h3>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2 flex flex-col gap-1.5">
                <label htmlFor="pay-plan-select" className="text-sm font-medium text-brand-ink">
                  Active Chit Plan
                </label>
                <select
                  id="pay-plan-select"
                  value={activeEnrollment.id}
                  onChange={(e) => setSelectedEnrollmentId(e.target.value)}
                  className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
                >
                  {activeEnrollments.map((enr) => (
                    <option key={enr.id} value={enr.id}>
                      {enr.planName} ({enr.enrollmentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pay-month-select" className="text-sm font-medium text-brand-ink">
                  Installment Month
                </label>
                <select
                  id="pay-month-select"
                  value={installmentMonth}
                  onChange={(e) => setInstallmentMonth(Number(e.target.value))}
                  className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
                >
                  {Array.from({ length: activeEnrollment.durationMonths }, (_, idx) => idx + 1).map(
                    (m) => (
                      <option key={m} value={m}>
                        Month {m}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            {/* Strictly Separated Q3 Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4">
              <div>
                <p className="text-xs text-brand-muted">Original Installment</p>
                <p className="mt-1 text-lg font-bold text-brand-ink">
                  <CurrencyDisplay
                    paise={
                      upiContext?.originalInstallmentPaise ??
                      activeEnrollment.currentMonthInstallmentPaise
                    }
                  />
                </p>
              </div>
              <div>
                <p className="text-xs text-brand-muted">Commission Deduction</p>
                <p className="mt-1 text-lg font-bold text-brand-emerald">
                  − <CurrencyDisplay paise={upiContext?.commissionDeductionPaise ?? 0} />
                </p>
              </div>
              <div>
                <p className="text-xs text-brand-muted">Net Amount Due</p>
                <p className="mt-1 text-lg font-bold text-brand-forest">
                  <CurrencyDisplay
                    paise={
                      upiContext?.netAmountDuePaise ??
                      activeEnrollment.currentMonthInstallmentPaise
                    }
                  />
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <Input
                label="Amount You Intend to Pay (₹)"
                type="number"
                min={1}
                step="0.01"
                required
                value={amountRupees}
                onChange={(e) => setAmountRupees(e.target.value)}
                hint="Enter the exact amount you transfer via UPI"
              />

              <div className="rounded-control border border-brand-border bg-brand-cream/60 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] text-brand-muted">Configured Plan UPI ID</p>
                  <p className="font-mono text-sm font-bold text-brand-ink truncate">
                    {upiContext?.upiId ?? 'Loading...'}
                  </p>
                </div>
                <Button type="button" variant="secondary" size="sm" onClick={handleCopyUpi}>
                  {copiedUpi ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUpi ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href={upiDeepLink}
                onClick={() => setUpiLaunched(true)}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-control bg-brand-cta px-6 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shadow-sm"
              >
                <ExternalLink className="h-4 w-4" />
                Pay Now via UPI App (₹{numericAmount.toLocaleString('en-IN')})
              </a>
              {upiLaunched && (
                <span className="text-xs font-medium text-brand-emerald">
                  UPI link opened — complete transfer manually and upload proof below.
                </span>
              )}
            </div>

            <Alert tone="warning" title="Manual Verification Policy">
              <span className="inline-flex items-start gap-1.5">
                <ShieldAlert className="h-4 w-4 text-semantic-warning shrink-0 mt-0.5" />
                MAGIZH SMART CHIT never debits your bank account automatically. Launching UPI does
                NOT confirm payment — your official payment ledger updates only after Admin verifies
                your uploaded screenshot and UTR.
              </span>
            </Alert>
          </Card>

          {/* Step 2: Upload Actual Payment Screenshot + UTR */}
          <Card className="space-y-5">
            <h3 className="text-base font-bold text-brand-ink">
              Step 2 — Upload Payment Screenshot &amp; UTR Reference
            </h3>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="UTR / UPI Transaction Reference Number"
                required
                value={utrNumber}
                onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                placeholder="e.g., 435198276543"
                hint="12-digit UTR or bank transaction reference shown on your UPI receipt"
              />

              <div className="space-y-2">
                <label htmlFor="payment-proof-file" className="block text-sm font-medium text-brand-ink">
                  Actual Payment Screenshot (PNG, JPG, WebP, or PDF — Max 5MB){' '}
                  <span className="text-semantic-danger">*</span>
                </label>
                <label
                  htmlFor="payment-proof-file"
                  className="flex flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-brand-border bg-brand-cream/40 px-4 py-6 text-center cursor-pointer hover:border-brand-emerald transition-colors"
                >
                  <UploadCloud className="h-6 w-6 text-brand-emerald" />
                  <span className="text-sm font-semibold text-brand-ink">
                    {proofFile ? proofFile.name : 'Choose payment screenshot file'}
                  </span>
                  <span className="text-xs text-brand-muted">
                    Stored privately — visible only to you and authorized Administrators
                  </span>
                  <input
                    id="payment-proof-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp,application/pdf"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                {proofPreviewUrl && (
                  <div className="rounded-control border border-brand-border bg-brand-surface p-3 space-y-2">
                    <p className="text-xs font-semibold text-brand-muted flex items-center gap-1.5">
                      <ImageIcon className="h-3.5 w-3.5" />
                      Selected Screenshot Preview
                    </p>
                    <img
                      src={proofPreviewUrl}
                      alt="Selected UPI payment proof preview"
                      className="max-h-56 rounded-control border border-brand-border object-contain"
                    />
                  </div>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={submitMutation.isPending}
              >
                {submitMutation.isPending
                  ? 'Uploading Proof & Submitting...'
                  : 'Submit Payment for Admin Verification'}
              </Button>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
