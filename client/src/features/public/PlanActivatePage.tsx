import { type FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, ShieldCheck, UserPlus } from 'lucide-react';
import { publicActivationRegistrationSchema } from '@magizh/shared';
import { ApiError, fetchPublishedPlanDetail } from '../../services/publicApi';
import { submitPublicActivationRequest } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

interface FormState {
  fullName: string;
  mobile: string;
  townCity: string;
  email: string;
  password: string;
  confirmPassword: string;
  referralCode: string;
}

const initialState: FormState = {
  fullName: '',
  mobile: '',
  townCity: '',
  email: '',
  password: '',
  confirmPassword: '',
  referralCode: '',
};

export function PlanActivatePage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [form, setForm] = useState<FormState>(initialState);
  const [showPasswords, setShowPasswords] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{
    requestId: string;
    memberCode: string;
    planName: string;
    resolvedReferrerName: string | null;
    message: string;
  } | null>(null);

  const { data: plan, isLoading: planLoading, error: planError } = useQuery({
    queryKey: ['public-plan-detail', slug],
    queryFn: () => fetchPublishedPlanDetail(slug),
    enabled: Boolean(slug),
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);

    const parsed = publicActivationRegistrationSchema.safeParse({
      planSlug: slug,
      ...form,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        mobile: flat.mobile?.[0],
        townCity: flat.townCity?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
        referralCode: flat.referralCode?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await submitPublicActivationRequest(parsed.data);
      setResult({
        requestId: res.requestId,
        memberCode: res.memberCode,
        planName: res.planName,
        resolvedReferrerName: res.resolvedReferrerName,
        message: res.message,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
        if (err.fieldErrors) {
          setFieldErrors({
            fullName: err.fieldErrors.fullName?.[0],
            mobile: err.fieldErrors.mobile?.[0],
            townCity: err.fieldErrors.townCity?.[0],
            email: err.fieldErrors.email?.[0],
            password: err.fieldErrors.password?.[0],
            confirmPassword: err.fieldErrors.confirmPassword?.[0],
            referralCode: err.fieldErrors.referralCode?.[0],
          });
        }
      } else {
        setServerError('Unable to submit activation request right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (planLoading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="h-80 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      </div>
    );
  }

  if (planError || !plan) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-5">
        <Alert tone="warning" title="Plan Not Available">
          The selected chit plan could not be found or is not currently published.
        </Alert>
        <Link
          to="/plans"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Browse Available Plans
        </Link>
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14 space-y-6">
        <Card featured className="space-y-5">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-card bg-brand-emerald-soft text-brand-emerald">
              <CheckCircle2 className="h-6 w-6" />
            </span>
            <div className="space-y-1">
              <StatusBadge status="PENDING" labelOverride="Pending Admin Approval" />
              <h1 className="text-xl sm:text-2xl font-bold text-brand-ink pt-1">
                Activation Request Submitted
              </h1>
              <p className="text-sm text-brand-muted leading-relaxed">{result.message}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4 text-sm">
            <div>
              <p className="text-xs text-brand-muted">Assigned Member ID</p>
              <p className="font-mono font-bold text-brand-ink text-base">{result.memberCode}</p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Request Reference</p>
              <p className="font-mono font-semibold text-brand-ink">{result.requestId}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs text-brand-muted">Requested Plan</p>
              <p className="font-semibold text-brand-emerald">{result.planName}</p>
            </div>
            {result.resolvedReferrerName && (
              <div className="sm:col-span-2">
                <p className="text-xs text-brand-muted">Verified Referrer</p>
                <p className="font-medium text-brand-ink">{result.resolvedReferrerName}</p>
              </div>
            )}
          </div>

          <Alert tone="warning" title="Login Enabled After Admin Approval">
            Your Member Portal login (using your registered mobile number and password) will be
            unlocked immediately once an Administrator approves your activation request.
          </Alert>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/plans"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-brand-border bg-brand-surface px-5 text-sm font-semibold text-brand-ink hover:bg-brand-cream"
            >
              Browse More Plans
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white hover:bg-brand-emerald-dark"
            >
              Go to Member Login
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-3">
          <Link
            to={`/plans/${plan.slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-gold hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Full Plan Schedule
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                Plan Activation &amp; Registration
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-white mt-1">{plan.name}</h1>
            </div>
            <div className="rounded-control bg-brand-forest-light border border-brand-gold/30 px-4 py-2.5 text-xs">
              <span className="text-white/75 block">{plan.durationMonths} Months · Total Scheduled</span>
              <CurrencyDisplay
                paise={plan.totalContributionPaise}
                className="text-base font-bold text-brand-gold"
              />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 pt-8 space-y-6">
        <Alert tone="info" title="Already an Approved MAGIZH SMART CHIT Member?">
          You do not need to create a second account to join another plan.{' '}
          <Link to="/login" className="font-semibold text-brand-emerald underline">
            Sign in to your Member Portal
          </Link>{' '}
          to request activation for additional chit plans under your existing Member ID.
        </Alert>

        <Card className="space-y-6">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-brand-ink">Member Registration Details</h2>
              <p className="text-xs sm:text-sm text-brand-muted">
                Your password becomes your Member Portal credential once Admin approves your
                request.
              </p>
            </div>
          </div>

          {serverError && (
            <Alert tone="danger" title="Registration Error">
              {serverError}
            </Alert>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                required
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="As per bank / ID records"
                error={fieldErrors.fullName}
              />
              <Input
                label="Mobile Number"
                type="tel"
                inputMode="numeric"
                required
                value={form.mobile}
                onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                placeholder="10-digit mobile number"
                hint="Used for Member Portal login after approval"
                error={fieldErrors.mobile}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Town / City"
                required
                value={form.townCity}
                onChange={(e) => setForm((f) => ({ ...f, townCity: e.target.value }))}
                placeholder="e.g., Salem, Coimbatore, Chennai"
                error={fieldErrors.townCity}
              />
              <Input
                label="Email Address"
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="you@example.com"
                error={fieldErrors.email}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Create Password"
                type={showPasswords ? 'text' : 'password'}
                required
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                placeholder="Min 8 chars, upper, lower & number"
                error={fieldErrors.password}
              />
              <Input
                label="Confirm Password"
                type={showPasswords ? 'text' : 'password'}
                required
                value={form.confirmPassword}
                onChange={(e) => setForm((f) => ({ ...f, confirmPassword: e.target.value }))}
                placeholder="Re-enter your password"
                error={fieldErrors.confirmPassword}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline"
              >
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPasswords ? 'Hide Passwords' : 'Show Passwords'}
              </button>
            </div>

            <div className="rounded-control border border-brand-border bg-brand-cream/60 p-4">
              <Input
                label="Referral ID (Optional)"
                value={form.referralCode}
                onChange={(e) => setForm((f) => ({ ...f, referralCode: e.target.value }))}
                placeholder="Enter referring member's ID if applicable (leave blank if none)"
                hint="Optional — not compulsory to join. Must belong to an existing active member if entered."
                error={fieldErrors.referralCode}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-brand-border">
              <p className="text-xs text-brand-muted flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-emerald shrink-0" />
                Passwords are hashed securely on the server. Account activates after Admin approval.
              </p>
              <Button type="submit" variant="cta" size="lg" disabled={submitting}>
                {submitting ? 'Submitting Request...' : 'Submit Activation Request'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
