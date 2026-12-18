import { type FormEvent, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Landmark, ShieldCheck } from 'lucide-react';
import { memberBankDetailsSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchMemberBankDetails, saveMemberBankDetails } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

export function MemberBankDetailsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['member-bank-details'],
    queryFn: fetchMemberBankDetails,
  });

  const [bankAccountHolder, setBankAccountHolder] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiId, setUpiId] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});
  const [statusMsg, setStatusMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  useEffect(() => {
    if (data?.bankDetails) {
      setBankAccountHolder(data.bankDetails.bankAccountHolder ?? '');
      setBankName(data.bankDetails.bankName ?? '');
      setIfscCode(data.bankDetails.ifscCode ?? '');
      setUpiId(data.bankDetails.upiId ?? '');
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: saveMemberBankDetails,
    onSuccess: (res) => {
      setAccountNumber('');
      setStatusMsg({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['member-bank-details'] });
    },
    onError: (err) => {
      setStatusMsg({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to save bank details.',
      });
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    const parsed = memberBankDetailsSchema.safeParse({
      bankAccountHolder,
      bankName,
      accountNumber,
      ifscCode,
      upiId,
    });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        bankAccountHolder: flat.bankAccountHolder?.[0],
        bankName: flat.bankName?.[0],
        accountNumber: flat.accountNumber?.[0],
        ifscCode: flat.ifscCode?.[0],
        upiId: flat.upiId?.[0],
      });
      return;
    }
    setFieldErrors({});
    mutation.mutate(parsed.data);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Bank Details</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Stored privately for verified prize disbursement and account settlement records.
        </p>
      </div>

      {!isLoading && data?.bankDetails.accountNumberMasked && (
        <Card className="bg-brand-emerald-soft/60 border-brand-emerald/25 space-y-2">
          <div className="flex items-center gap-2 text-brand-emerald font-semibold text-sm">
            <ShieldCheck className="h-4 w-4" />
            Saved Bank Record on File
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-brand-ink">
            <p>
              <span className="text-brand-muted">Holder:</span> {data.bankDetails.bankAccountHolder}
            </p>
            <p>
              <span className="text-brand-muted">Bank:</span> {data.bankDetails.bankName}
            </p>
            <p className="font-mono">
              <span className="text-brand-muted font-sans">Account:</span>{' '}
              {data.bankDetails.accountNumberMasked}
            </p>
            <p className="font-mono">
              <span className="text-brand-muted font-sans">IFSC:</span> {data.bankDetails.ifscCode}
            </p>
            {data.bankDetails.upiId && (
              <p className="sm:col-span-2">
                <span className="text-brand-muted">UPI ID:</span> {data.bankDetails.upiId}
              </p>
            )}
          </div>
        </Card>
      )}

      <Card className="space-y-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <Landmark className="h-4 w-4" />
          </span>
          <h3 className="text-base font-bold text-brand-ink">Update Bank Account Information</h3>
        </div>

        {statusMsg && <Alert tone={statusMsg.tone}>{statusMsg.text}</Alert>}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Account Holder Name"
              required
              value={bankAccountHolder}
              onChange={(e) => setBankAccountHolder(e.target.value)}
              placeholder="Name as on bank passbook"
              error={fieldErrors.bankAccountHolder}
            />
            <Input
              label="Bank Name"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="e.g., State Bank of India"
              error={fieldErrors.bankName}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Account Number"
              inputMode="numeric"
              required
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="9 to 18 digit account number"
              hint="Displayed masked after saving for your privacy"
              error={fieldErrors.accountNumber}
            />
            <Input
              label="IFSC Code"
              required
              value={ifscCode}
              onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
              placeholder="e.g., SBIN0001234"
              error={fieldErrors.ifscCode}
            />
          </div>

          <Input
            label="UPI ID (Optional)"
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="e.g., membername@okaxis"
            error={fieldErrors.upiId}
          />

          <Button type="submit" variant="primary" disabled={mutation.isPending}>
            {mutation.isPending ? 'Saving...' : 'Save Bank Details'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
