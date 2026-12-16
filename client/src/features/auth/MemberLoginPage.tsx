import { lazy, Suspense, type FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { memberLoginSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { memberLogin } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

const PreviewDemoGate =
  import.meta.env.MODE === 'preview'
    ? lazy(() =>
        import('../../components/shared/PreviewDemoGate').then((m) => ({
          default: m.PreviewDemoGate,
        })),
      )
    : null;

export function MemberLoginPage() {
  const navigate = useNavigate();
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [serverError, setServerError] = useState<{ code?: string; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);

    const parsed = memberLoginSchema.safeParse({ mobile, password });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({ mobile: flat.mobile?.[0], password: flat.password?.[0] });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await memberLogin(parsed.data);
      navigate('/member', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError({ code: err.code, message: err.message });
      } else {
        setServerError({ message: 'Unable to sign in right now. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  }

  const isPendingError = serverError?.code === 'ACCOUNT_PENDING_APPROVAL';

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16 space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to MAGIZH SMART CHIT Home
      </Link>

      <Card className="space-y-5">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-forest text-brand-gold">
            <Lock className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
              Member Portal
            </p>
            <h1 className="text-xl font-bold text-brand-ink">Member Login</h1>
          </div>
        </div>

        {serverError && (
          <Alert
            tone={isPendingError ? 'warning' : 'danger'}
            title={isPendingError ? 'Pending Admin Approval' : 'Sign-In Blocked'}
          >
            {serverError.message}
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Mobile Number"
            type="tel"
            inputMode="numeric"
            required
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="10-digit registered mobile"
            error={fieldErrors.mobile}
          />

          <div className="space-y-1.5">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              error={fieldErrors.password}
            />
            <div className="flex items-center justify-between pt-0.5">
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand-muted hover:text-brand-ink"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? 'Hide' : 'Show'}
              </button>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-brand-emerald hover:underline"
              >
                Forgot Password?
              </Link>
            </div>
          </div>

          <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
            {submitting ? 'Signing In...' : 'Sign In to Member Portal'}
          </Button>
        </form>

        {PreviewDemoGate && (
          <Suspense fallback={null}>
            <PreviewDemoGate portal="member" />
          </Suspense>
        )}

        <div className="rounded-control border border-brand-border bg-brand-cream/70 p-3.5 text-xs text-brand-ink/85 flex items-start gap-2">
          <ShieldCheck className="h-4 w-4 text-brand-emerald shrink-0 mt-0.5" />
          <span>
            Only Admin-approved active members can access the Member Portal. New members can{' '}
            <Link to="/plans" className="font-semibold text-brand-emerald underline">
              select a chit plan
            </Link>{' '}
            to submit an activation request.
          </span>
        </div>
      </Card>
    </div>
  );
}
