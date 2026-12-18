import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, CheckCircle2, Clock, Copy, Users, Wallet } from 'lucide-react';
import { fetchMemberReferrals } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberReferralsPage() {
  const [copied, setCopied] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-referrals'],
    queryFn: fetchMemberReferrals,
  });

  if (isLoading) {
    return <div className="h-56 animate-pulse rounded-card bg-brand-surface border border-brand-border" />;
  }

  if (isError || !data?.referrals) {
    return <Alert tone="danger">Unable to load Referral Dashboard.</Alert>;
  }

  const ref = data.referrals;
  const fullReferralLink =
    typeof window !== 'undefined' ? `${window.location.origin}${ref.referralPath}` : ref.referralPath;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(fullReferralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  type ReferralRow = (typeof ref.directReferrals)[number];
  const columns: DataColumn<ReferralRow>[] = [
    {
      key: 'code',
      header: 'Member ID',
      render: (r) => <span className="font-mono font-semibold text-brand-emerald">{r.memberCode}</span>,
    },
    {
      key: 'name',
      header: 'Member Name',
      render: (r) => <span className="font-semibold text-brand-ink">{r.fullName}</span>,
    },
    {
      key: 'city',
      header: 'Town / City',
      render: (r) => <span className="text-brand-muted">{r.townCity}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (r) => <StatusBadge status={r.accountStatus} />,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Referral Dashboard</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Linked strictly to verified MAGIZH SMART CHIT member accounts. Qualifying commissions are
          generated only from Admin-approved member payments.
        </p>
      </div>

      {/* Referral ID & Copy Link Card */}
      <Card featured className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-emerald">
              Your Permanent Referral ID
            </p>
            <p className="font-mono text-2xl font-bold text-brand-ink">{ref.referralCode}</p>
            <p className="text-xs text-brand-muted break-all">{fullReferralLink}</p>
          </div>
          <Button variant="primary" onClick={handleCopy} className="shrink-0">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link Copied' : 'Copy Referral Link'}
          </Button>
        </div>
      </Card>

      {/* Referral & Commission Summary Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Direct Referrals"
          value={String(ref.totalDirectReferrals)}
          helper={`${ref.activeReferrals} Active · ${ref.pendingReferrals} Pending`}
          icon={<Users className="h-4 w-4" />}
          tone="forest"
        />
        <StatCard
          label="Referrals with Approved Payments"
          value={String(ref.referralsWithApprovedPayments)}
          helper="Admin-verified paying referrals"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Commission Pending"
          value={<CurrencyDisplay paise={ref.commissionPendingPaise} />}
          helper="Pending settlement / adjustment"
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Commission Approved / Adjusted"
          value={<CurrencyDisplay paise={ref.commissionAdjustedOrPaidPaise} />}
          helper="Applied to same-month installment"
          icon={<Wallet className="h-4 w-4" />}
          tone="gold"
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-bold text-brand-ink">Direct Referrals</h3>
        <DataTable
          columns={columns}
          data={ref.directReferrals}
          rowKey={(r) => r.memberCode}
          emptyMessage="No direct referrals linked to your account yet. Share your Referral ID or Link above."
        />
      </section>
    </div>
  );
}
