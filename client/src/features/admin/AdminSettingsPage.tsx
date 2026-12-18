import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, LogOut, Settings, ShieldAlert } from 'lucide-react';
import { adminChangePasswordSchema, adminSettingsUpdateSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchAdminSettings, updateAdminSettings } from '../../services/adminApi';
import { adminChangePassword, adminRevokeAllSessions } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function AdminSettingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: fetchAdminSettings,
  });

  const [organizationName, setOrganizationName] = useState('MAGIZH SMART CHIT');
  const [defaultUpiId, setDefaultUpiId] = useState('magizhchit@upi');
  const [supportEmail, setSupportEmail] = useState('chit-support@magizhgroups.in');
  const [officeHours, setOfficeHours] = useState('Monday – Saturday, 9:30 AM – 6:30 PM IST');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  // Admin Account Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityFeedback, setSecurityFeedback] = useState<{
    tone: 'success' | 'danger';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (data?.settings) {
      setOrganizationName(data.settings.organizationName);
      setDefaultUpiId(data.settings.defaultUpiId);
      setSupportEmail(data.settings.supportEmail);
      setOfficeHours(data.settings.officeHours);
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: updateAdminSettings,
    onSuccess: (res) => {
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save settings.',
      });
    },
  });

  const passwordMutation = useMutation({
    mutationFn: adminChangePassword,
    onSuccess: (res) => {
      setSecurityFeedback({ tone: 'success', text: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    },
    onError: (err) => {
      setSecurityFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update administrator password.',
      });
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: adminRevokeAllSessions,
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ['admin-session'] });
      queryClient.clear();
      navigate('/admin/login', { replace: true });
    },
    onError: (err) => {
      setSecurityFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to revoke active sessions.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const parsed = adminSettingsUpdateSchema.safeParse({
      organizationName,
      defaultUpiId,
      supportEmail,
      officeHours,
    });
    if (!parsed.success) {
      setFeedback({
        tone: 'danger',
        text: 'Please check the settings fields (ensure valid UPI ID & email).',
      });
      return;
    }
    mutation.mutate(parsed.data);
  }

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setSecurityFeedback(null);
    const parsed = adminChangePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ??
        'Enter your current password and a strong 12+ character new password.';
      setSecurityFeedback({ tone: 'danger', text: firstError });
      return;
    }
    passwordMutation.mutate(parsed.data);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
          <Settings className="h-5 w-5 text-brand-emerald" />
          Organization &amp; Payment Settings
        </h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Every configuration update is logged in Admin Audit History.
        </p>
      </div>

      <Card className="space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Organization Brand Name"
            required
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
          />
          <Input
            label="Default Collection UPI ID"
            required
            value={defaultUpiId}
            onChange={(e) => setDefaultUpiId(e.target.value)}
            hint="Used as default when creating new chit plans"
          />
          <Input
            label="Official Support Email"
            type="email"
            required
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
          />
          <Input
            label="Office Hours"
            required
            value={officeHours}
            onChange={(e) => setOfficeHours(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Organization Settings'}
          </Button>
        </form>
      </Card>

      {/* Admin Account Security: Password Rotation & Session Revocation */}
      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-bold text-brand-ink">Administrator Account Security</h3>
            <p className="text-xs text-brand-muted mt-0.5">
              Rotate your Admin password (minimum 12 characters with upper, lower, and number). Other
              active Admin sessions are revoked automatically and logged to Audit History.
            </p>
          </div>
        </div>

        {securityFeedback && <Alert tone={securityFeedback.tone}>{securityFeedback.text}</Alert>}

        <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
          <Input
            label="Current Administrator Password"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <Input
            label="New Administrator Password"
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="At least 12 characters including uppercase, lowercase, and a number"
          />
          <Input
            label="Confirm New Password"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={passwordMutation.isPending}>
            {passwordMutation.isPending ? 'Updating Password...' : 'Update Admin Password'}
          </Button>
        </form>

        <div className="border-t border-brand-border pt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2 text-xs text-brand-muted">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
            <span>
              Immediately revoke every active Admin session across all devices and return to Admin
              Login.
            </span>
          </div>
          <Button
            type="button"
            variant="danger"
            size="sm"
            disabled={revokeSessionsMutation.isPending}
            onClick={() => revokeSessionsMutation.mutate()}
            className="shrink-0"
          >
            <LogOut className="h-4 w-4" />
            {revokeSessionsMutation.isPending ? 'Revoking...' : 'Revoke All Sessions'}
          </Button>
        </div>
      </Card>
    </div>
  );
}
