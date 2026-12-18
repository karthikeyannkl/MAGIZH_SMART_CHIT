import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { Alert } from '../../components/ui/Alert';

const TERMS_SECTIONS = [
  {
    title: '1. Public Plan Information & Schedule Governance',
    body: [
      'All published chit plans—including monthly installment amounts, scheduled prize amounts, seat limits, payment deadlines, and special conditions—are configured and published exclusively by authorized MAGIZH SMART CHIT Administrators.',
      'Published plans are version-controlled. Any schedule modification made after members enroll creates a new plan version with audit logging and does not silently modify existing enrolled members’ agreed obligations.',
    ],
  },
  {
    title: '2. Registration, Activation & Admin Approval',
    body: [
      'Requesting plan activation requires accurate personal contact details (Full Name, Mobile Number, Town/City, Email Address) and a secure password. Providing a Referral ID is optional.',
      'All new registrations and plan activation requests remain in Pending Approval status until reviewed and approved by an authorized Administrator. Pending or rejected accounts are not permitted to access Member Portal dashboards.',
      'An approved member may activate multiple chit plans under one Member Account without creating duplicate accounts.',
    ],
  },
  {
    title: '3. Manual UPI Payments & Official Ledger Verification',
    body: [
      'MAGIZH SMART CHIT does not automatically debit any member’s bank account. Clicking Pay Now opens the member’s chosen UPI application for manual payment initiation.',
      'Opening a UPI app or submitting a payment screenshot and UTR does not confirm payment. Only an Admin-approved verification record updates the official immutable Payment Ledger and reduces outstanding dues.',
      'Pending, approved, and rejected payment submissions are recorded and displayed separately for financial clarity.',
    ],
  },
  {
    title: '4. Referral Attribution & Commission Rules',
    body: [
      'Referral relationships are linked permanently to verified member accounts. Self-referral and invalid referral codes are prohibited.',
      'Referral commissions are generated strictly from qualifying, Admin-approved member payments in accordance with the approved payment-sequence commission rules (2%, 3%, 5%), monthly cut-off rules (15th of the month), and same-month leader installment deduction display rules. Rejected or unverified payments never generate commission.',
    ],
  },
  {
    title: '5. Seat / Prize Allocation & Default Policy',
    body: [
      'Seat and prize allocation requests are evaluated strictly against published plan terms and configured seat capacities—never via unapproved or random selection logic.',
      'Overdue installments, default events, or early cancellation requests are governed by the published plan terms and documented Admin settlement procedures.',
    ],
  },
  {
    title: '6. Data Privacy & Security',
    body: [
      'Member financial records, bank details, and uploaded payment proofs are private and protected by server-side role-based access control. Member financial information is never exposed publicly.',
    ],
  },
];

export function TermsPage() {
  return (
    <div className="pb-16 space-y-8">
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Governance &amp; Disclosures
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Terms &amp; Conditions
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Clear operating terms governing public plan viewing, member activation, manual UPI
            verification, immutable ledgers, and privacy on MAGIZH SMART CHIT.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 sm:px-6 space-y-5">
        <Alert tone="warning" title="No Guaranteed Investment Returns">
          MAGIZH SMART CHIT operates strictly according to published chit plan schedules and
          verified member contributions. No unapproved returns, bonuses, or automatic bank debits
          are offered.
        </Alert>

        {TERMS_SECTIONS.map((sec) => (
          <Card key={sec.title} className="space-y-2.5">
            <h2 className="text-base sm:text-lg font-bold text-brand-ink">{sec.title}</h2>
            {sec.body.map((paragraph) => (
              <p key={paragraph} className="text-sm text-brand-ink/85 leading-relaxed">
                {paragraph}
              </p>
            ))}
          </Card>
        ))}

        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            to="/plans"
            className="inline-flex min-h-[44px] items-center rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white hover:bg-brand-emerald-dark transition-colors"
          >
            Browse Published Plans
          </Link>
          <Link
            to="/contact"
            className="inline-flex min-h-[44px] items-center rounded-control border border-brand-border bg-brand-surface px-5 text-sm font-semibold text-brand-ink hover:bg-brand-cream transition-colors"
          >
            Contact Support for Clarifications
          </Link>
        </div>
      </div>
    </div>
  );
}
