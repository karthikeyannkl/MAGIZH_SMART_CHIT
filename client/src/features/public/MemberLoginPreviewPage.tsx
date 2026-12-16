import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';

/**
 * Clean Phase 3 handoff screen for Member Login (Mobile + Password).
 * Enforces strict separation: no Admin link is ever exposed on Member login.
 */
export function MemberLoginPreviewPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 sm:py-16 space-y-6">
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
              Member Portal Access
            </p>
            <h1 className="text-xl font-bold text-brand-ink">Member Login</h1>
          </div>
        </div>

        <Alert tone="info" title="Member Authentication Lands in Phase 3">
          Secure server-side Member Login (Mobile Number + Argon2id Password + HttpOnly sessions +
          Admin-approval status gate + Forgot/Reset Password) will be activated in{' '}
          <strong>Phase 3</strong>.
        </Alert>

        <div className="rounded-control border border-brand-border bg-brand-cream/70 p-3.5 text-xs text-brand-ink/85 space-y-1.5">
          <p className="font-semibold text-brand-ink flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-brand-emerald" />
            Access Rules
          </p>
          <p>
            Only Admin-approved Active members can sign in. Pending or rejected applications are
            blocked server-side.
          </p>
        </div>

        <div className="text-center text-xs text-brand-muted">
          New to MAGIZH SMART CHIT?{' '}
          <Link to="/plans" className="font-semibold text-brand-emerald underline">
            Browse Available Plans
          </Link>{' '}
          to inspect schedules first.
        </div>
      </Card>
    </div>
  );
}
