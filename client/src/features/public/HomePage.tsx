import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  Layers,
  Lock,
  PhoneCall,
  Scale,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { fetchPublishedPlans } from '../../services/publicApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { PlanCard } from '../../components/shared/PlanCard';

const TRUST_PILLARS = [
  {
    title: '100% Public Schedule Visibility',
    description:
      'Review every monthly installment, scheduled prize benefit, and plan condition openly before creating an account.',
    icon: <BookOpenCheck className="h-5 w-5" />,
  },
  {
    title: 'Admin-Verified Ledger Clarity',
    description:
      'Manual UPI payments are confirmed only after authentic screenshot and UTR review—never auto-debited or unverified.',
    icon: <FileCheck2 className="h-5 w-5" />,
  },
  {
    title: 'One Account, Multiple Plans',
    description:
      'Activate and track multiple independent chit plans under a single approved Member ID with isolated plan ledgers.',
    icon: <Layers className="h-5 w-5" />,
  },
  {
    title: 'Immutable Audit & Version Safety',
    description:
      'Published plans use versioned schedules so enrolled members’ financial commitments are never silently altered.',
    icon: <ShieldCheck className="h-5 w-5" />,
  },
];

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Browse Published Plans',
    description:
      'Compare durations, monthly installment schedules, prize tables, and full terms without logging in.',
  },
  {
    step: '02',
    title: 'Request Activation',
    description:
      'Submit your registration details and optional Referral ID. Accounts remain in Pending Approval until verified by Admin.',
  },
  {
    step: '03',
    title: 'Pay Monthly via UPI',
    description:
      'Log into your Member Portal, review your exact due amount, pay manually via UPI, and upload your screenshot & UTR.',
  },
  {
    step: '04',
    title: 'Verified Ledger & Allocation',
    description:
      'Admin verification credits your official plan ledger, tracks eligible referral adjustments, and manages seat/prize allocations.',
  },
];

const FAQS = [
  {
    q: 'Do I need to create an account just to view chit plans and monthly schedules?',
    a: 'No. Every published MAGIZH SMART CHIT plan—including the full month-by-month installment and prize schedule, fees, deadlines, and terms—is publicly visible without logging in.',
  },
  {
    q: 'When does my Member Portal login become active after submitting an activation request?',
    a: 'Your account remains in Pending Approval status until an authorized Administrator reviews and approves your registration and selected plan. Only approved active members can log into the Member Portal.',
  },
  {
    q: 'Is a Referral ID mandatory to register?',
    a: 'No. Referral ID is completely optional. If you were referred by an existing member, you may enter their Referral ID during registration; otherwise you can leave it blank.',
  },
  {
    q: 'Can one member join more than one chit plan?',
    a: 'Yes. You never need to create a second account. Once approved, you can request activation for additional plans directly from your Member Portal—each plan keeps its own independent schedule, payment history, and ledger.',
  },
  {
    q: 'Does clicking "Pay Now" automatically debit my bank account?',
    a: 'Never. Clicking Pay Now only opens your configured UPI application for manual payment. You must complete the transfer yourself and submit your actual payment screenshot and UTR reference for official Admin verification.',
  },
];

export function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const {
    data: plans,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['public-plans'],
    queryFn: () => fetchPublishedPlans(),
  });

  const hasIllustrativeBanner = plans?.some((p) => p.isIllustrativeDevCatalog);

  return (
    <div className="space-y-14 pb-16">
      {/* Premium Emerald Fintech Hero */}
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-gold/40 bg-brand-forest-light px-3.5 py-1 text-xs font-semibold text-brand-gold">
                <ShieldCheck className="h-3.5 w-3.5" />
                MAGIZH SMART CHIT · Transparent Financial Discipline
              </span>

              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-bold tracking-tight leading-[1.15] text-white">
                Structured Chit Savings Built on Clarity, Verification &amp; Trust.
              </h1>

              <p className="text-base sm:text-lg text-white/80 leading-relaxed max-w-2xl">
                Explore every published chit plan and month-by-month installment schedule openly—no
                login required. Join with Admin-verified accountability, manual UPI proof tracking,
                and immutable member ledgers.
              </p>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link
                  to="/plans"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-brand-cta px-6 text-base font-semibold text-white hover:bg-brand-cta-dark transition-colors shadow-sm"
                >
                  Browse Available Plans
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control border border-white/25 bg-brand-forest-light px-6 text-base font-semibold text-white hover:bg-brand-emerald hover:border-brand-emerald transition-colors"
                >
                  <Lock className="h-4 w-4 text-brand-gold" />
                  Member Login
                </Link>
              </div>
            </div>

            {/* Right Trust Governance Card (Zero Fake Metrics) */}
            <div className="lg:col-span-5">
              <div className="rounded-card border border-brand-gold/30 bg-brand-forest-light/70 p-5 sm:p-6 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                  Core Financial Safeguards
                </p>
                <ul className="space-y-3.5 text-sm text-white/90">
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-brand-gold shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">No Login to Inspect Schedules</p>
                      <p className="text-xs text-white/75">
                        Every monthly installment and scheduled prize figure is published upfront.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-brand-gold shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Manual UPI + UTR Verification</p>
                      <p className="text-xs text-white/75">
                        Zero automatic bank debits; official ledgers update only after Admin review.
                      </p>
                    </div>
                  </li>
                  <li className="flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-brand-gold shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-white">Separated Financial Clarity</p>
                      <p className="text-xs text-white/75">
                        Pending submissions, approved payments, and commission deductions are never
                        blended into one opaque balance.
                      </p>
                    </div>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Brand Introduction / Trust Pillars */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
            Why MAGIZH SMART CHIT
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-brand-ink tracking-tight">
            Built for Financial Clarity from Day One
          </h2>
          <p className="text-sm sm:text-base text-brand-muted leading-relaxed">
            MAGIZH SMART CHIT operates as a dedicated, independent chit management portal designed
            around verifiable records, clear member obligations, and strict role separation.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST_PILLARS.map((pillar) => (
            <Card key={pillar.title} className="space-y-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                {pillar.icon}
              </span>
              <h3 className="text-base font-semibold text-brand-ink">{pillar.title}</h3>
              <p className="text-sm text-brand-muted leading-relaxed">{pillar.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Published Chit Plans Preview */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
              Available Plans
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-brand-ink tracking-tight">
              Published Chit Plans
            </h2>
            <p className="text-sm text-brand-muted">
              Select any plan to inspect its full month-by-month installment and prize schedule.
            </p>
          </div>
          <Link
            to="/plans"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-brand-border bg-brand-surface px-4 text-sm font-semibold text-brand-emerald hover:bg-brand-emerald-soft transition-colors self-start sm:self-auto"
          >
            View All Plans
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {hasIllustrativeBanner && (
          <Alert tone="info" title="Phase 2 Development Catalog Preview">
            The sample plans below are served live from the backend Public Plans API for Phase 2
            verification and will be replaced by your Admin-published plans configured in Phase 5.
          </Alert>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[380px] animate-pulse rounded-card border border-brand-border bg-brand-surface"
              />
            ))}
          </div>
        ) : isError ? (
          <Alert tone="danger" title="Unable to Load Published Plans">
            Could not fetch published chit plans from the server right now. Please try again in a
            moment.
          </Alert>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {(plans ?? []).map((plan, idx) => (
              <PlanCard key={plan.id} plan={plan} featured={idx === 1} />
            ))}
          </div>
        )}
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
              Simple Process
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold text-brand-ink tracking-tight">
              How MAGIZH SMART CHIT Works
            </h2>
          </div>
          <Link
            to="/how-it-works"
            className="text-sm font-semibold text-brand-emerald hover:underline inline-flex items-center gap-1"
          >
            Read Full Guide <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <Card key={item.step} className="space-y-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand-forest text-xs font-bold text-brand-gold tabular-currency">
                {item.step}
              </span>
              <h3 className="text-base font-semibold text-brand-ink">{item.title}</h3>
              <p className="text-sm text-brand-muted leading-relaxed">{item.description}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Main Benefits Highlight Strip */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <Card className="bg-brand-forest text-white border-brand-forest-light" padding="lg">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                Member Advantages
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                Designed Around Practical Member Needs
              </h2>
              <p className="text-sm text-white/80 leading-relaxed">
                Clean mobile-first portals, dedicated plan dashboards, transparent payment history,
                and accountable referral records—without clutter or confusion.
              </p>
              <Link
                to="/benefits"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white hover:bg-brand-emerald-dark transition-colors mt-1"
              >
                Explore All Benefits
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-control bg-brand-forest-light p-4 space-y-2 border border-white/10">
                <Smartphone className="h-5 w-5 text-brand-gold" />
                <h3 className="text-sm font-semibold text-white">Mobile-First Clarity</h3>
                <p className="text-xs text-white/75 leading-relaxed">
                  Clean responsive views crafted for everyday smartphones with zero clipped tables.
                </p>
              </div>
              <div className="rounded-control bg-brand-forest-light p-4 space-y-2 border border-white/10">
                <Wallet className="h-5 w-5 text-brand-gold" />
                <h3 className="text-sm font-semibold text-white">Multi-Plan Control</h3>
                <p className="text-xs text-white/75 leading-relaxed">
                  Hold Pongal, Regular, or Goal plans independently under one verified account.
                </p>
              </div>
              <div className="rounded-control bg-brand-forest-light p-4 space-y-2 border border-white/10">
                <Scale className="h-5 w-5 text-brand-gold" />
                <h3 className="text-sm font-semibold text-white">Strict Rule Integrity</h3>
                <p className="text-xs text-white/75 leading-relaxed">
                  Every ledger credit, deduction, and seat allocation is audited server-side.
                </p>
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* FAQ Accordion */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 space-y-5">
        <div className="text-center space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
            Frequently Asked Questions
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold text-brand-ink">
            Clear Answers Before You Join
          </h2>
        </div>

        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.q}
                className="rounded-card border border-brand-border bg-brand-surface shadow-card overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex min-h-[54px] w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm sm:text-base font-semibold text-brand-ink hover:bg-brand-cream/40 transition-colors"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-brand-emerald transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="border-t border-brand-border/70 px-5 py-4 text-sm text-brand-muted leading-relaxed">
                        {faq.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </section>

      {/* Legal Disclosure & Contact Banner */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 space-y-5">
        <Alert tone="warning" title="Important Transparency & Legal Disclosure">
          All chit plan schedules, installment obligations, prize schedules, and allocation criteria
          are governed exclusively by the Admin-published plan terms in effect at enrollment. MAGIZH
          SMART CHIT does not promise guaranteed investment returns and does not perform automatic
          bank debits.{' '}
          <Link to="/terms" className="font-semibold text-brand-emerald underline">
            Read Full Terms &amp; Conditions
          </Link>
          .
        </Alert>

        <Card className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
              <PhoneCall className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-brand-ink">
                Have questions about a chit schedule or activation?
              </h3>
              <p className="text-sm text-brand-muted">
                Reach our official support desk or sign in if your account is already approved.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 w-full sm:w-auto">
            <Link
              to="/contact"
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center rounded-control border border-brand-border bg-brand-surface px-5 text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
            >
              Contact Us
            </Link>
            <Link
              to="/login"
              className="inline-flex min-h-[44px] flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white hover:bg-brand-emerald-dark transition-colors"
            >
              <Lock className="h-4 w-4" />
              Member Login
            </Link>
          </div>
        </Card>
      </section>
    </div>
  );
}
