import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileSpreadsheet, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import { changePasswordSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchMemberSession, memberChangePassword, memberLogout } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';

/**
 * Phase 3 Authenticated Member Landing Shell (strictly separate from Public Website & Admin).
 * Expands into the complete 11-item Slide-Out Sidebar Member Portal in Phase 4.
 */
export function MemberPortalShell() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-session'],
    queryFn: fetchMemberSession,
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center p-6">
        <p className="text-sm font-medium text-brand-muted">Verifying secure member session...</p>
      </div>
    );
  }

  if (isError || !data?.member) {
    navigate('/login', { replace: true });
    return null;
  }

  const { member } = data;

  async function handleLogout() {
    await memberLogout();
    queryClient.removeQueries({ queryKey: ['member-session'] });
    navigate('/login', { replace: true });
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setPwError(
        flat.currentPassword?.[0] ?? flat.newPassword?.[0] ?? flat.confirmPassword?.[0] ?? 'Invalid password fields.',
      );
      return;
    }

    setPwSubmitting(true);
    try {
      const res = await memberChangePassword(parsed.data);
      setPwSuccess(res.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : 'Unable to update password.');
    } finally {
      setPwSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold">
              MAGIZH SMART CHIT · Member Portal
            </p>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">
              {member.fullName} ({member.memberCode})
            </h1>
          </div>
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
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Member ID"
            value={<span className="font-mono">{member.memberCode}</span>}
            helper={`Referral ID: ${member.referralCode}`}
            icon={<ShieldCheck className="h-4 w-4" />}
            tone="forest"
          />
          <StatCard
            label="Account Status"
            value={<StatusBadge status={member.status} labelOverride="Active Member" />}
            helper={`${member.mobile} · ${member.townCity}`}
            icon={<CheckCircle2 className="h-4 w-4" />}
            tone="emerald"
          />
          <StatCard
            label="Activated Chit Plans"
            value={String(member.enrollments.length)}
            helper={`${member.pendingRequests.length} pending activation request(s)`}
            icon={<FileSpreadsheet className="h-4 w-4" />}
            tone="gold"
          />
        </div>

        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-brand-ink">Activated Chit Plans</h2>
          {member.enrollments.length === 0 ? (
            <p className="text-sm text-brand-muted">No active enrollments yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {member.enrollments.map((enr) => (
                <div
                  key={enr.id}
                  className="rounded-control border border-brand-border bg-brand-cream/60 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-emerald">
                      {enr.enrollmentCode}
                    </span>
                    <StatusBadge status={enr.status === 'ACTIVE' ? 'ACTIVE' : 'CLOSED'} />
                  </div>
                  <h3 className="text-base font-bold text-brand-ink">{enr.planName}</h3>
                  <p className="text-xs text-brand-muted">
                    {enr.durationMonths} Months · Locked to Plan Version v{enr.planVersionNumber}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4 max-w-xl">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
              <KeyRound className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-brand-ink">Change Password</h2>
              <p className="text-xs text-brand-muted">
                Updating your password signs out all other active member sessions.
              </p>
            </div>
          </div>

          {pwSuccess && <Alert tone="success">{pwSuccess}</Alert>}
          {pwError && <Alert tone="danger">{pwError}</Alert>}

          <form onSubmit={handleChangePassword} noValidate className="space-y-3.5">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 chars, upper, lower & number"
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button type="submit" variant="primary" disabled={pwSubmitting}>
              {pwSubmitting ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </Card>

        <Alert tone="info" title="Phase 3 Authenticated Session Verified">
          Full 11-item Member Portal slide-out sidebar, multi-plan browsing/activation, payment
          submission, and referral views arrive in Phases 4–7.
        </Alert>
      </main>
    </div>
  );
}
