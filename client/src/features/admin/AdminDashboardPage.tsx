import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  FilePlus2,
  FileSpreadsheet,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { fetchAdminDashboard } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminDashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: fetchAdminDashboard,
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <div key={n} className="h-28 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        ))}
      </div>
    );
  }

  if (isError || !data?.metrics) {
    return <Alert tone="danger">Unable to load live Administrator Dashboard metrics.</Alert>;
  }

  const m = data.metrics;

  return (
    <div className="space-y-6">
      {/* Header Action Bar */}
      <Card className="bg-brand-forest text-white border-brand-forest-light flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Live Operations Overview
          </p>
          <h2 className="text-xl sm:text-2xl font-bold text-white">
            MAGIZH SMART CHIT Administration
          </h2>
          <p className="text-xs sm:text-sm text-white/75">
            Every figure below is computed directly from live database/ledger records.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <Link
            to="/admin/plans/new"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-brand-cta px-4 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors"
          >
            <FilePlus2 className="h-4 w-4" />
            Create New Plan
          </Link>
          <Link
            to="/admin/activations"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-brand-emerald px-4 text-sm font-semibold text-white hover:bg-brand-emerald-dark transition-colors"
          >
            <ClipboardCheck className="h-4 w-4" />
            Review Activations ({m.pendingActivationRequests})
          </Link>
        </div>
      </Card>

      {/* Members & Plans KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Members"
          value={String(m.totalMembers)}
          helper={`${m.activeMembers} Active · ${m.pendingMembers} Pending · ${m.rejectedMembers} Rejected`}
          icon={<Users className="h-4 w-4" />}
          tone="forest"
        />
        <StatCard
          label="Published Chit Plans"
          value={String(m.totalPublishedPlans)}
          helper={`${m.totalPlans} Total plans · ${m.activePlansWithEnrollments} with active enrollments`}
          icon={<FileSpreadsheet className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Pending Activation Requests"
          value={String(m.pendingActivationRequests)}
          helper="Requires Admin review"
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Pending Payment Requests"
          value={String(m.pendingPaymentRequests)}
          helper="Awaiting screenshot & UTR verification"
          icon={<CreditCard className="h-4 w-4" />}
          tone="warning"
        />
      </section>

      {/* Financial & Commission KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Approved Payments (Official Ledger)"
          value={<CurrencyDisplay paise={m.approvedPaymentsTotalPaise} />}
          helper={`${m.approvedPaymentsCount} verified payment ledger record(s)`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Rejected Payment Submissions"
          value={String(m.rejectedPaymentsCount)}
          helper="Excluded from official ledgers & commissions"
          icon={<XCircle className="h-4 w-4" />}
          tone="danger"
        />
        <StatCard
          label="Referral Commission Summary"
          value={<CurrencyDisplay paise={m.referralCommissionTotalPaise} />}
          helper="Generated strictly from qualifying approved payments"
          icon={<Wallet className="h-4 w-4" />}
          tone="gold"
        />
      </section>
    </div>
  );
}
