import { type FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
import { adminSettingsUpdateSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchAdminSettings, updateAdminSettings } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: fetchAdminSettings,
  });

  const [organizationName, setOrganizationName] = useState('MAGIZH SMART CHIT');
  const [defaultUpiId, setDefaultUpiId] = useState('magizhchit@upi');
  const [supportEmail, setSupportEmail] = useState('chit-support@magizhgroups.in');
  const [officeHours, setOfficeHours] = useState('Monday – Saturday, 9:30 AM – 6:30 PM IST');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (data?.settings) {
      setOrganizationName(data.settings.organizationName);
      setDefaultUpiId(data.settings.defaultUpiId);
      setSupportEmail(data.settings.supportEmail);
      setOfficeHours(data.settings.officeHours);
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: updateAdminSettings,
    onSuccess: (res) => {
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save settings.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const parsed = adminSettingsUpdateSchema.safeParse({
      organizationName,
      defaultUpiId,
      supportEmail,
      officeHours,
    });
    if (!parsed.success) {
      setFeedback({ tone: 'danger', text: 'Please check the settings fields (ensure valid UPI ID & email).' });
      return;
    }
    mutation.mutate(parsed.data);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
          <Settings className="h-5 w-5 text-brand-emerald" />
          Organization &amp; Payment Settings
        </h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Every configuration update is logged in Admin Audit History.
        </p>
      </div>

      <Card className="space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <Input
            label="Organization Brand Name"
            required
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
          />
          <Input
            label="Default Collection UPI ID"
            required
            value={defaultUpiId}
            onChange={(e) => setDefaultUpiId(e.target.value)}
            hint="Used as default when creating new chit plans"
          />
          <Input
            label="Official Support Email"
            type="email"
            required
            value={supportEmail}
            onChange={(e) => setSupportEmail(e.target.value)}
          />
          <Input
            label="Office Hours"
            required
            value={officeHours}
            onChange={(e) => setOfficeHours(e.target.value)}
          />
          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Organization Settings'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
