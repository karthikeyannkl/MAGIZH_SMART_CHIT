import { Award, BarChart3, Bell, CreditCard, Users, Wallet } from 'lucide-react';
import { Card } from '../../components/ui/Card';

function AdminStageCard({
  icon,
  title,
  phase,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  phase: string;
  description: string;
}) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">{title}</h2>
      </div>
      <Card className="py-10 text-center space-y-3">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-card bg-brand-emerald-soft text-brand-emerald mx-auto">
          {icon}
        </span>
        <h3 className="text-base font-bold text-brand-ink">Scheduled for {phase}</h3>
        <p className="text-xs sm:text-sm text-brand-muted max-w-lg mx-auto leading-relaxed">
          {description}
        </p>
      </Card>
    </div>
  );
}

export function AdminPaymentsPlaceholder() {
  return (
    <AdminStageCard
      icon={<CreditCard className="h-5 w-5" />}
      title="Payment Verification"
      phase="Phase 6 — Payment System"
      description="Review member-uploaded UPI screenshots, verify UTR references, compare submitted amounts, and approve or reject payments via atomic immutable ledger transactions."
    />
  );
}

export function AdminAllocationsPlaceholder() {
  return (
    <AdminStageCard
      icon={<Award className="h-5 w-5" />}
      title="Seat / Prize Allocation"
      phase="Phase 8 — Seat & Prize Allocation"
      description="Configure seat limits, review member allocation requests against confirmed plan rules, and maintain permanent allocation history."
    />
  );
}

export function AdminReferralsPlaceholder() {
  return (
    <AdminStageCard
      icon={<Users className="h-5 w-5" />}
      title="Referral Management"
      phase="Phase 7 — Referral & Commission Engine"
      description="Inspect permanent member-to-member referral trees and execute audited administrative referral corrections where needed."
    />
  );
}

export function AdminCommissionsPlaceholder() {
  return (
    <AdminStageCard
      icon={<Wallet className="h-5 w-5" />}
      title="Commission Management"
      phase="Phase 7 — Referral & Commission Engine"
      description="Audit immutable 2% / 3% / 5% payment-sequence commissions, 15th-of-month cut-off eligibility, and same-month leader installment deductions."
    />
  );
}

export function AdminReportsPlaceholder() {
  return (
    <AdminStageCard
      icon={<BarChart3 className="h-5 w-5" />}
      title="Reports"
      phase="Phase 9 — Reports & Notifications"
      description="Generate date- and plan-filtered Member, Payment, Referral, and Commission reports with CSV export reconciled directly against official ledgers."
    />
  );
}

export function AdminNotificationsPlaceholder() {
  return (
    <AdminStageCard
      icon={<Bell className="h-5 w-5" />}
      title="Notifications"
      phase="Phase 9 — Reports & Notifications"
      description="Send targeted or broadcast member notifications and track delivery history."
    />
  );
}
