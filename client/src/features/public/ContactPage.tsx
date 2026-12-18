import { type FormEvent, useState } from 'react';
import { Clock, Mail, MapPin, Phone, Send, ShieldCheck } from 'lucide-react';
import { publicContactInquirySchema } from '@magizh/shared';
import { ApiError, submitContactInquiry } from '../../services/publicApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

interface FormState {
  fullName: string;
  mobile: string;
  email: string;
  subject: string;
  message: string;
}

const initialForm: FormState = {
  fullName: '',
  mobile: '',
  email: '',
  subject: '',
  message: '',
};

export function ContactPage() {
  const [form, setForm] = useState<FormState>(initialForm);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ referenceId: string; message: string } | null>(
    null,
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);
    setConfirmation(null);

    const parsed = publicContactInquirySchema.safeParse(form);
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        fullName: flat.fullName?.[0],
        mobile: flat.mobile?.[0],
        email: flat.email?.[0],
        subject: flat.subject?.[0],
        message: flat.message?.[0],
      });
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await submitContactInquiry(parsed.data);
      setConfirmation({ referenceId: res.referenceId, message: res.message });
      setForm(initialForm);
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
        if (err.fieldErrors) {
          setFieldErrors({
            fullName: err.fieldErrors.fullName?.[0],
            mobile: err.fieldErrors.mobile?.[0],
            email: err.fieldErrors.email?.[0],
            subject: err.fieldErrors.subject?.[0],
            message: err.fieldErrors.message?.[0],
          });
        }
      } else {
        setServerError('Unable to submit your inquiry right now. Please try again shortly.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="pb-16 space-y-10">
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Official Support Desk
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            Contact MAGIZH SMART CHIT
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Have a question about published chit schedules, activation approval, or payment
            verification? Reach our support desk directly.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Contact Details */}
        <div className="lg:col-span-5 space-y-4">
          <Card className="space-y-4">
            <h2 className="text-lg font-bold text-brand-ink">Official Channels</h2>
            <div className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                  <Mail className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-brand-ink">Support Email</p>
                  <p className="text-brand-muted">chit-support@magizhgroups.in</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                  <Phone className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-brand-ink">Member Assistance</p>
                  <p className="text-brand-muted">Available for published plan &amp; verification queries</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                  <Clock className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-brand-ink">Office Hours</p>
                  <p className="text-brand-muted">Monday – Saturday, 9:30 AM – 6:30 PM IST</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-semibold text-brand-ink">Portal Address</p>
                  <p className="text-brand-muted">magizhgroups.in/chit · Tamil Nadu, India</p>
                </div>
              </div>
            </div>
          </Card>

          <Alert tone="info" title="Security Reminder">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="h-4 w-4 text-brand-emerald inline" />
              MAGIZH SMART CHIT staff will never ask for your password, UPI PIN, or OTP.
            </span>
          </Alert>
        </div>

        {/* Contact Inquiry Form */}
        <div className="lg:col-span-7">
          <Card className="space-y-5">
            <div>
              <h2 className="text-lg font-bold text-brand-ink">Send an Inquiry</h2>
              <p className="text-xs sm:text-sm text-brand-muted">
                All fields are validated securely before submission.
              </p>
            </div>

            {confirmation && (
              <Alert tone="success" title={`Inquiry Received (${confirmation.referenceId})`}>
                {confirmation.message}
              </Alert>
            )}

            {serverError && (
              <Alert tone="danger" title="Submission Failed">
                {serverError}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Full Name"
                  required
                  value={form.fullName}
                  onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="Enter your full name"
                  error={fieldErrors.fullName}
                />
                <Input
                  label="Mobile Number"
                  type="tel"
                  inputMode="numeric"
                  required
                  value={form.mobile}
                  onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                  placeholder="10-digit Indian mobile"
                  error={fieldErrors.mobile}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Email Address"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="you@example.com"
                  error={fieldErrors.email}
                />
                <Input
                  label="Subject"
                  required
                  value={form.subject}
                  onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                  placeholder="Plan schedule / Activation query"
                  error={fieldErrors.subject}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="contact-message" className="text-sm font-medium text-brand-ink">
                  Message <span className="text-semantic-danger">*</span>
                </label>
                <textarea
                  id="contact-message"
                  rows={4}
                  required
                  value={form.message}
                  onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="Share your question or the plan name you are inquiring about..."
                  className={`w-full rounded-control border bg-brand-surface p-3.5 text-sm text-brand-ink placeholder:text-brand-muted/70 transition-colors ${
                    fieldErrors.message
                      ? 'border-semantic-danger'
                      : 'border-brand-border hover:border-brand-emerald/50 focus:border-brand-emerald'
                  }`}
                />
                {fieldErrors.message && (
                  <p className="text-xs font-medium text-semantic-danger" role="alert">
                    {fieldErrors.message}
                  </p>
                )}
              </div>

              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting Inquiry...' : 'Submit Inquiry'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
