import { type FormEvent, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { resetPasswordSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { memberResetPassword } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);

    const parsed = resetPasswordSchema.safeParse({ token, newPassword, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        token: flat.token?.[0],
        newPassword: flat.newPassword?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await memberResetPassword(parsed.data);
      setDoneMessage(res.message);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'Unable to reset password.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16 space-y-6">
      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Member Login
      </Link>

      <Card className="space-y-5">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <KeyRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-brand-ink">Reset Password</h1>
            <p className="text-xs text-brand-muted">Choose a strong new password for your account.</p>
          </div>
        </div>

        {doneMessage ? (
          <div className="space-y-4">
            <Alert tone="success" title="Password Updated">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-semantic-success shrink-0" />
                {doneMessage}
              </span>
            </Alert>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-control bg-brand-emerald text-sm font-semibold text-white hover:bg-brand-emerald-dark"
            >
              Sign In with New Password
            </Link>
          </div>
        ) : (
          <>
            {serverError && <Alert tone="danger">{serverError}</Alert>}
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Input
                label="Reset Token"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
                error={fieldErrors.token}
              />
              <Input
                label="New Password"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars, upper, lower & number"
                error={fieldErrors.newPassword}
              />
              <Input
                label="Confirm New Password"
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                error={fieldErrors.confirmPassword}
              />
              <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
                {submitting ? 'Updating Password...' : 'Update Password'}
              </Button>
            </form>
          </>
        )}
      </Card>
    </div>
  );
}
