import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ClipboardCheck, CreditCard, Search, ShieldCheck, UserCheck } from 'lucide-react';
import { Card } from '../../components/ui/Card';

const STEPS = [
  {
    number: '01',
    title: 'Explore Published Plans Without Login',
    icon: <Search className="h-5 w-5" />,
    summary:
      'Browse every published MAGIZH SMART CHIT plan publicly, including duration, seat limits, monthly installment rows, prize schedules, deadlines, and full legal terms.',
    points: [
      'Zero login wall to inspect schedules or conditions.',
      'All figures come directly from Admin-published plan versions.',
    ],
  },
  {
    number: '02',
    title: 'Submit an Activation & Registration Request',
    icon: <ClipboardCheck className="h-5 w-5" />,
    summary:
      'Click Activate on your chosen plan and enter your Full Name, Mobile Number, Town/City, Email, Password, and an optional Referral ID.',
    points: [
      'Referral ID is optional — never mandatory.',
      'Existing approved members can add additional plans to the same account without duplicating accounts.',
    ],
  },
  {
    number: '03',
    title: 'Admin Review & Account Activation',
    icon: <UserCheck className="h-5 w-5" />,
    summary:
      'An authorized Administrator reviews your application, validates any optional referral link, and approves your account and selected plan.',
    points: [
      'Pending or rejected accounts cannot access protected member dashboards.',
      'Only after Admin approval does your Member Login become active.',
    ],
  },
  {
    number: '04',
    title: 'Manual UPI Payment, Screenshot & UTR Verification',
    icon: <CreditCard className="h-5 w-5" />,
    summary:
      'Each month, open your Member Portal, review your exact Original Installment, any eligible Commission Deduction, and Net Amount Due, pay manually via UPI, and submit your screenshot & UTR.',
    points: [
      'Zero automated bank debits — you control every transfer manually.',
      'Official payment ledgers update only after Admin verifies the uploaded screenshot and UTR.',
    ],
  },
  {
    number: '05',
    title: 'Immutable Ledger, Referrals & Seat Allocation',
    icon: <ShieldCheck className="h-5 w-5" />,
    summary:
      'Approved payments generate permanent ledger records, calculate qualifying referral commissions under confirmed rules, and support seat/prize allocation requests.',
    points: [
      'Pending, approved, and rejected submissions are always shown separately.',
      'Every Admin approval and allocation decision is recorded in immutable audit history.',
    ],
  },
];

export function HowItWorksPage() {
  return (
    <div className="pb-16 space-y-10">
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Step-by-Step Guide
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            How MAGIZH SMART CHIT Works
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Every step from plan discovery to verified ledger accounting is engineered for clarity,
            manual payment accountability, and strict Admin oversight.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 sm:px-6 space-y-5">
        {STEPS.map((step) => (
          <Card key={step.number} className="flex flex-col sm:flex-row gap-5">
            <div className="flex items-center sm:flex-col sm:items-center gap-3 shrink-0">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-card bg-brand-forest text-brand-gold font-bold text-base tabular-currency">
                {step.number}
              </span>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                {step.icon}
              </span>
            </div>
            <div className="space-y-2.5 flex-1">
              <h2 className="text-lg font-bold text-brand-ink">{step.title}</h2>
              <p className="text-sm text-brand-muted leading-relaxed">{step.summary}</p>
              <ul className="space-y-1.5 pt-1">
                {step.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 text-sm text-brand-ink/85">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-emerald mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        ))}

        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/plans"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-control bg-brand-cta px-6 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors"
          >
            Browse Available Chit Plans
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/contact"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-control border border-brand-border bg-brand-surface px-6 text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Ask a Question
          </Link>
        </div>
      </div>
    </div>
  );
}
