import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  FileCheck2,
  Layers,
  Lock,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';

const BENEFITS = [
  {
    title: 'Upfront Schedule Transparency',
    description:
      'Inspect every monthly installment amount, due schedule, and published prize figure before submitting any registration request.',
    icon: <BookOpen className="h-5 w-5" />,
  },
  {
    title: 'Single Account, Multiple Plans',
    description:
      'Enroll in multiple independent chit plans under one verified Member ID—each with its own payment history, due tracker, and ledger.',
    icon: <Layers className="h-5 w-5" />,
  },
  {
    title: 'Separated & Honest Balances',
    description:
      'Approved payments, pending verifications, original installments, and eligible commission deductions are always shown distinctly.',
    icon: <FileCheck2 className="h-5 w-5" />,
  },
  {
    title: 'Manual UPI Control',
    description:
      'You initiate every transfer yourself in your trusted UPI app and submit your own screenshot and UTR reference—zero automatic debits.',
    icon: <Smartphone className="h-5 w-5" />,
  },
  {
    title: 'Accountable Referral Structure',
    description:
      'Referrals are tied permanently to real member accounts, with transparent commission ledger tracking strictly from verified payments.',
    icon: <Users className="h-5 w-5" />,
  },
  {
    title: 'Version-Protected Plan Integrity',
    description:
      'Once you enroll in a published plan version, later schedule revisions cannot silently alter your agreed financial obligations.',
    icon: <ShieldCheck className="h-5 w-5" />,
  },
  {
    title: 'Private & Secure Proof Storage',
    description:
      'Uploaded payment screenshots are stored privately and accessible only to you and authorized Administrators—never exposed publicly.',
    icon: <Lock className="h-5 w-5" />,
  },
];

export function BenefitsPage() {
  return (
    <div className="pb-16 space-y-10">
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Member Value &amp; Safeguards
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Benefits of MAGIZH SMART CHIT
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Built for clarity, verified records, and long-term trust—without exaggerated promises or
            hidden terms.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map((item) => (
            <Card key={item.title} className="space-y-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                {item.icon}
              </span>
              <h2 className="text-base font-bold text-brand-ink">{item.title}</h2>
              <p className="text-sm text-brand-muted leading-relaxed">{item.description}</p>
            </Card>
          ))}
        </div>

        <Alert tone="info" title="Accuracy Commitment">
          MAGIZH SMART CHIT does not advertise invented bonus schemes or guaranteed investment
          yields. Every benefit, prize amount, and fee is strictly governed by the Admin-published
          plan schedule you review prior to activation.
        </Alert>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/plans"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-control bg-brand-cta px-6 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors"
          >
            View Published Plans
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to="/terms"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-control border border-brand-border bg-brand-surface px-6 text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Review Terms &amp; Conditions
          </Link>
        </div>
      </div>
    </div>
  );
}
