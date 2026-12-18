import { type FormEvent, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { HelpCircle, Mail, Phone, Send } from 'lucide-react';
import { memberSupportTicketSchema, type MemberSupportTicketInput } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { createMemberSupportTicket, fetchMemberSupportTickets } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { StatusBadge } from '../../components/ui/StatusBadge';

export function MemberSupportPage() {
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<MemberSupportTicketInput['category']>('PLAN_QUERY');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data } = useQuery({
    queryKey: ['member-support-tickets'],
    queryFn: fetchMemberSupportTickets,
  });

  const mutation = useMutation({
    mutationFn: createMemberSupportTicket,
    onSuccess: (res) => {
      setSubject('');
      setMessage('');
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['member-support-tickets'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to submit support ticket.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const parsed = memberSupportTicketSchema.safeParse({ category, subject, message });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFeedback({
        tone: 'danger',
        text: flat.subject?.[0] ?? flat.message?.[0] ?? 'Please fill out all fields.',
      });
      return;
    }
    mutation.mutate(parsed.data);
  }

  const tickets = data?.tickets ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Help &amp; Support</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Raise a tracked support request or contact our official assistance desk.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                <HelpCircle className="h-4 w-4" />
              </span>
              <h3 className="text-base font-bold text-brand-ink">Raise a Support Ticket</h3>
            </div>

            {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-category" className="text-sm font-medium text-brand-ink">
                  Topic Category
                </label>
                <select
                  id="support-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as MemberSupportTicketInput['category'])
                  }
                  className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
                >
                  <option value="PLAN_QUERY">Chit Plan &amp; Schedule Query</option>
                  <option value="PAYMENT_VERIFICATION">Payment &amp; UTR Verification</option>
                  <option value="REFERRAL">Referral &amp; Commission Query</option>
                  <option value="ACCOUNT">Profile / Bank Account</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <Input
                label="Subject"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your question"
              />

              <div className="flex flex-col gap-1.5">
                <label htmlFor="support-message" className="text-sm font-medium text-brand-ink">
                  Message <span className="text-semantic-danger">*</span>
                </label>
                <textarea
                  id="support-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Provide your plan enrollment code or UTR reference if applicable..."
                  className="w-full rounded-control border border-brand-border bg-brand-surface p-3.5 text-sm text-brand-ink focus:border-brand-emerald"
                />
              </div>

              <Button type="submit" variant="primary" disabled={mutation.isPending}>
                <Send className="h-4 w-4" />
                {mutation.isPending ? 'Submitting...' : 'Submit Support Ticket'}
              </Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <Card className="space-y-3 text-sm">
            <h3 className="text-base font-bold text-brand-ink">Official Assistance Desk</h3>
            <p className="flex items-center gap-2 text-brand-ink/85">
              <Mail className="h-4 w-4 text-brand-emerald" />
              chit-support@magizhgroups.in
            </p>
            <p className="flex items-center gap-2 text-brand-ink/85">
              <Phone className="h-4 w-4 text-brand-emerald" />
              Mon–Sat, 9:30 AM – 6:30 PM IST
            </p>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-base font-bold text-brand-ink">My Support Tickets ({tickets.length})</h3>
            {tickets.length === 0 ? (
              <p className="text-xs text-brand-muted">You have not submitted any tickets yet.</p>
            ) : (
              <div className="space-y-2.5">
                {tickets.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-control border border-brand-border bg-brand-cream/50 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-brand-emerald">
                        {t.ticketCode}
                      </span>
                      <StatusBadge
                        status={t.status === 'RESOLVED' ? 'APPROVED' : 'PENDING'}
                        labelOverride={t.status}
                      />
                    </div>
                    <p className="text-sm font-semibold text-brand-ink">{t.subject}</p>
                    <p className="text-xs text-brand-muted line-clamp-2">{t.message}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
