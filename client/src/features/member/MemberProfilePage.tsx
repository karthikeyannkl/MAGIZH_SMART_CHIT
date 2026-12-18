import { type FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { KeyRound, User } from 'lucide-react';
import { changePasswordSchema, memberProfileUpdateSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { memberChangePassword } from '../../services/authApi';
import { updateMemberProfile } from '../../services/memberApi';
import { useMemberContext } from '../../components/layout/MemberLayout';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function MemberProfilePage() {
  const { member } = useMemberContext();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(member.fullName);
  const [townCity, setTownCity] = useState(member.townCity);
  const [profileMsg, setProfileMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const profileMutation = useMutation({
    mutationFn: updateMemberProfile,
    onSuccess: (res) => {
      setProfileMsg({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['member-session'] });
      void queryClient.invalidateQueries({ queryKey: ['member-dashboard'] });
    },
    onError: (err) => {
      setProfileMsg({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update profile.',
      });
    },
  });

  const passwordMutation = useMutation({
    mutationFn: memberChangePassword,
    onSuccess: (res) => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ tone: 'success', text: res.message });
    },
    onError: (err) => {
      setPwMsg({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update password.',
      });
    },
  });

  function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    setProfileMsg(null);
    const parsed = memberProfileUpdateSchema.safeParse({ fullName, townCity });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setProfileMsg({
        tone: 'danger',
        text: flat.fullName?.[0] ?? flat.townCity?.[0] ?? 'Check profile fields.',
      });
      return;
    }
    profileMutation.mutate(parsed.data);
  }

  function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    const parsed = changePasswordSchema.safeParse({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setPwMsg({
        tone: 'danger',
        text:
          flat.currentPassword?.[0] ??
          flat.newPassword?.[0] ??
          flat.confirmPassword?.[0] ??
          'Check password fields.',
      });
      return;
    }
    passwordMutation.mutate(parsed.data);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">My Profile</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Manage your member details and account password security.
        </p>
      </div>

      {/* Immutable Identity Summary */}
      <Card className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-brand-cream/60">
        <div>
          <p className="text-xs text-brand-muted">Member ID</p>
          <p className="font-mono font-bold text-brand-ink">{member.memberCode}</p>
        </div>
        <div>
          <p className="text-xs text-brand-muted">Referral ID</p>
          <p className="font-mono font-bold text-brand-emerald">{member.referralCode}</p>
        </div>
        <div>
          <p className="text-xs text-brand-muted">Registered Mobile</p>
          <p className="font-semibold text-brand-ink">{member.mobile}</p>
        </div>
        <div>
          <p className="text-xs text-brand-muted">Registered Email</p>
          <p className="font-semibold text-brand-ink break-all">{member.email}</p>
        </div>
      </Card>

      {/* Editable Profile */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <User className="h-4 w-4" />
          </span>
          <h3 className="text-base font-bold text-brand-ink">Personal Information</h3>
        </div>

        {profileMsg && <Alert tone={profileMsg.tone}>{profileMsg.text}</Alert>}

        <form onSubmit={handleProfileSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              label="Town / City"
              required
              value={townCity}
              onChange={(e) => setTownCity(e.target.value)}
            />
          </div>
          <Button type="submit" variant="primary" disabled={profileMutation.isPending}>
            {profileMutation.isPending ? 'Saving...' : 'Update Profile'}
          </Button>
        </form>
      </Card>

      {/* Change Password */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <KeyRound className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-base font-bold text-brand-ink">Change Password</h3>
            <p className="text-xs text-brand-muted">
              Changing your password signs out other active sessions automatically.
            </p>
          </div>
        </div>

        {pwMsg && <Alert tone={pwMsg.tone}>{pwMsg.text}</Alert>}

        <form onSubmit={handlePasswordSubmit} noValidate className="space-y-4">
          <Input
            label="Current Password"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
          </div>
          <Button type="submit" variant="forest" disabled={passwordMutation.isPending}>
            {passwordMutation.isPending ? 'Updating Password...' : 'Update Password'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
