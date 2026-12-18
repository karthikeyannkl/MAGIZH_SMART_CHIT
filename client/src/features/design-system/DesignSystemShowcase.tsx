import { useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  calculateCommissionPaise,
  computeLeaderInstallmentBreakdown,
  getConfirmedCommissionRateBps,
  rupeesToPaise,
} from '@magizh/shared';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { ConfirmDialog } from '../../components/ui/Modal';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge, type FinancialStatus } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';
import { SlideSidebar, type SidebarNavItem } from '../../components/layout/SlideSidebar';

interface SampleScheduleRow {
  month: number;
  installmentPaise: number;
  prizePaise: number;
  status: FinancialStatus;
}

const sampleScheduleRows: SampleScheduleRow[] = [
  { month: 1, installmentPaise: 500000, prizePaise: 5000000, status: 'APPROVED' },
  { month: 2, installmentPaise: 500000, prizePaise: 5200000, status: 'PENDING' },
  { month: 3, installmentPaise: 550000, prizePaise: 5500000, status: 'DRAFT' },
];

const memberSidebarPreviewItems: SidebarNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  { id: 'plans', label: 'My Chit Plans', icon: <FileSpreadsheet className="h-4 w-4" />, badge: '2' },
  { id: 'payments', label: 'Monthly Payments', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'history', label: 'Payment History', icon: <Clock className="h-4 w-4" /> },
  { id: 'allocations', label: 'Seat / Prize Allocation', icon: <Award className="h-4 w-4" /> },
  { id: 'referrals', label: 'Referral Dashboard', icon: <Users className="h-4 w-4" /> },
  { id: 'commissions', label: 'Referral Commission Ledger', icon: <Wallet className="h-4 w-4" /> },
  { id: 'bank', label: 'Bank Details', icon: <Landmark className="h-4 w-4" /> },
  { id: 'profile', label: 'My Profile', icon: <User className="h-4 w-4" /> },
  { id: 'support', label: 'Help & Support', icon: <HelpCircle className="h-4 w-4" /> },
  { id: 'logout', label: 'Logout', icon: <LogOut className="h-4 w-4" /> },
];

const brandSwatches = [
  { name: 'Emerald Primary', token: '--color-emerald', hex: '#0F6B4F', textLight: true },
  { name: 'Deep Forest', token: '--color-forest', hex: '#103D32', textLight: true },
  { name: 'Dark Orange CTA', token: '--color-cta', hex: '#C65B2A', textLight: true },
  { name: 'Warm Cream', token: '--color-cream', hex: '#F7F4EA', textLight: false },
  { name: 'Pure Surface', token: '--color-surface', hex: '#FFFFFF', textLight: false },
  { name: 'Champagne Gold', token: '--color-gold', hex: '#C9A45C', textLight: false },
];

/**
 * Phase 1 Design System & Component Foundation Verification Screen.
 * Uses only illustrative verified blueprint examples (never fake production records).
 */
export function DesignSystemShowcase() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmedNote, setConfirmedNote] = useState<string | null>(null);

  // Verified Q1/Q3 illustrative math from confirmed rules: ₹6,600 * 2% = ₹132; ₹6,600 - ₹132 = ₹6,468
  const originalInstallment = rupeesToPaise(6600);
  const firstTierBps = getConfirmedCommissionRateBps(1, true);
  const sampleCommission = calculateCommissionPaise(originalInstallment, firstTierBps);
  const leaderBreakdown = computeLeaderInstallmentBreakdown(originalInstallment, sampleCommission);

  const columns: DataColumn<SampleScheduleRow>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span className="font-semibold">Month {r.month}</span>,
    },
    {
      key: 'installment',
      header: 'Illustrative Installment',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.installmentPaise} className="font-semibold" />,
    },
    {
      key: 'prize',
      header: 'Illustrative Prize',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.prizePaise} className="text-brand-emerald font-semibold" />,
    },
    {
      key: 'status',
      header: 'Status Token',
      align: 'right',
      render: (r) => <StatusBadge status={r.status} />,
    },
  ];

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Preview slide-out sidebar"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-forest-light text-white hover:bg-brand-emerald transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold truncate">
                MAGIZH SMART CHIT
              </p>
              <h1 className="text-sm sm:text-base font-bold text-white truncate">
                Phase 1 — Brand &amp; Design System Foundation
              </h1>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-brand-gold/40 bg-brand-forest-light px-3 py-1 text-xs font-semibold text-brand-gold">
            <ShieldCheck className="h-3.5 w-3.5" />
            Premium Emerald Fintech
          </span>
        </div>
      </header>

      <SlideSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        portalLabel="Member Sidebar Preview"
        items={memberSidebarPreviewItems}
        activeId={activeNav}
        onSelect={setActiveNav}
        footerNote="Single slide-out sidebar rule — zero bottom nav."
      />

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-6 sm:px-6 sm:py-10">
        {/* Hero Banner */}
        <section className="rounded-card bg-brand-forest px-5 py-6 sm:px-8 sm:py-9 text-white border border-brand-forest-light">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-block rounded-full bg-brand-gold/15 px-3 py-1 text-xs font-semibold text-brand-gold">
                UI/UX Pro Max · 21st.dev Primitives · Framer Motion
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Transparent, Disciplined Financial Architecture
              </h2>
              <p className="text-sm sm:text-[15px] text-white/80 leading-relaxed">
                This verification screen confirms the MAGIZH SMART CHIT Emerald Fintech tokens,
                tabular INR formatting, separated financial KPIs, single slide-out sidebar, and
                mobile-first responsive data tables before Phase 2 Public Website development.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="cta" onClick={() => setConfirmOpen(true)}>
                Preview Confirm Dialog
              </Button>
              <Button
                variant="secondary"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-white/30"
                onClick={() => setSidebarOpen(true)}
              >
                Open Slide Sidebar
              </Button>
            </div>
          </div>
        </section>

        {confirmedNote && (
          <Alert tone="success" title="Interaction Verified">
            {confirmedNote}
          </Alert>
        )}

        {/* Separated Financial Metrics Preview (Verified Q3 Example) */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-brand-ink">
                Confirmed Q3 Leader Deduction Display Rule
              </h3>
              <p className="text-xs sm:text-sm text-brand-muted">
                Original Installment, Commission Deduction, and Net Amount Due are always displayed
                separately — never merged into one balance.
              </p>
            </div>
            <StatusBadge status="APPROVED" labelOverride="Exact Integer-Paise Math" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Original Monthly Installment"
              value={<CurrencyDisplay paise={leaderBreakdown.originalInstallmentPaise} />}
              helper="Published plan installment amount"
              icon={<CreditCard className="h-4 w-4" />}
              tone="forest"
            />
            <StatCard
              label="Same-Month Commission Deduction (2%)"
              value={
                <span className="text-brand-emerald">
                  − <CurrencyDisplay paise={leaderBreakdown.commissionDeductionPaise} />
                </span>
              }
              helper="1st eligible approved referral payment"
              icon={<CheckCircle2 className="h-4 w-4" />}
              tone="emerald"
            />
            <StatCard
              label="Net Amount Due"
              value={<CurrencyDisplay paise={leaderBreakdown.netAmountDuePaise} />}
              helper="Verified example: ₹6,600 − ₹132 = ₹6,468"
              icon={<Wallet className="h-4 w-4" />}
              tone="gold"
            />
          </div>
        </section>

        {/* Brand Color Palette */}
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-brand-ink">Brand Color Tokens</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {brandSwatches.map((swatch) => (
              <div
                key={swatch.token}
                className="overflow-hidden rounded-card border border-brand-border bg-brand-surface shadow-card"
              >
                <div
                  className="flex h-16 items-end p-2.5"
                  style={{ backgroundColor: swatch.hex }}
                >
                  <span
                    className={`text-xs font-mono font-semibold ${
                      swatch.textLight ? 'text-white' : 'text-brand-ink'
                    }`}
                  >
                    {swatch.hex}
                  </span>
                </div>
                <div className="p-2.5">
                  <p className="text-xs font-semibold text-brand-ink truncate">{swatch.name}</p>
                  <p className="text-[11px] font-mono text-brand-muted truncate">{swatch.token}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Buttons, Status Badges & Form Controls */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-brand-ink">Button &amp; Status System</h3>
            <div className="flex flex-wrap gap-2.5">
              <Button variant="primary">Primary Emerald</Button>
              <Button variant="cta">Action CTA</Button>
              <Button variant="forest">Deep Forest</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="danger">Reject</Button>
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-brand-border">
              <StatusBadge status="ACTIVE" />
              <StatusBadge status="APPROVED" />
              <StatusBadge status="PENDING" />
              <StatusBadge status="REJECTED" />
              <StatusBadge status="PUBLISHED" />
              <StatusBadge status="DRAFT" />
            </div>
          </Card>

          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-brand-ink">Accessible Form Controls</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                label="Mobile Number"
                placeholder="10-digit mobile"
                required
                hint="Validated server-side & client-side"
              />
              <Input
                label="Referral ID (Optional)"
                placeholder="Optional referral code"
                hint="Never mandatory for registration"
              />
            </div>
          </Card>
        </section>

        {/* Responsive DataTable Showcase */}
        <section className="space-y-3">
          <div>
            <h3 className="text-lg font-semibold text-brand-ink">
              Responsive Financial Schedule Table
            </h3>
            <p className="text-xs sm:text-sm text-brand-muted">
              Illustrative sample values only (not approved business terms). Automatically stacks
              into mobile cards below 768px so 360px devices have zero horizontal overflow.
            </p>
          </div>
          <DataTable
            columns={columns}
            data={sampleScheduleRows}
            rowKey={(r) => String(r.month)}
          />
        </section>

        <Alert tone="info" title="Phase 1 Scope Notice">
          Currently selected sidebar preview section:{' '}
          <strong className="capitalize">{activeNav}</strong>. Public Website pages, Member
          Registration, and Admin Schedule Builder will be implemented in Phases 2–5 after your
          Phase 1 sign-off.
        </Alert>
      </main>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          setConfirmedNote(
            'Framer Motion ConfirmDialog verified — keyboard Escape, backdrop dismiss, and accessible focus rings active.',
          );
        }}
        title="Verify MAGIZH Modal & Motion Primitive"
        description="Confirming tests the reusable Framer Motion dialog used across Admin approval, payment verification, and plan publishing workflows."
        confirmLabel="Confirm Verification"
      />
    </div>
  );
}
