import { type FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { forgotPasswordSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { memberForgotPassword } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [response, setResponse] = useState<{ message: string; devResetToken?: string } | null>(
    null,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setResponse(null);

    const parsed = forgotPasswordSchema.safeParse({ identifier });
    if (!parsed.success) {
      setError(parsed.error.flatten().fieldErrors.identifier?.[0] ?? 'Enter mobile or email.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await memberForgotPassword(parsed.data);
      setResponse({ message: res.message, devResetToken: res.devResetToken });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to process request.');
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
            <h1 className="text-xl font-bold text-brand-ink">Forgot Password</h1>
            <p className="text-xs text-brand-muted">
              Request a single-use password reset link for your active account.
            </p>
          </div>
        </div>

        {error && <Alert tone="danger">{error}</Alert>}

        {response && (
          <Alert tone="success" title="Reset Request Processed">
            <p>{response.message}</p>
            {response.devResetToken && (
              <div className="mt-3 pt-3 border-t border-semantic-success/25">
                <p className="text-xs font-semibold text-brand-ink mb-1">
                  Local Development Reset Link:
                </p>
                <Link
                  to={`/reset-password?token=${encodeURIComponent(response.devResetToken)}`}
                  className="text-xs font-semibold text-brand-emerald underline break-all"
                >
                  Open Password Reset Page
                </Link>
              </div>
            )}
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Registered Mobile Number or Email"
            required
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            placeholder="10-digit mobile or email address"
          />
          <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
            {submitting ? 'Generating Reset Link...' : 'Request Password Reset'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
