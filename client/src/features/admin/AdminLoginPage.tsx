import { lazy, Suspense, type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { adminLoginSchema } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { adminLogin } from '../../services/authApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

const PreviewDemoGate =
  import.meta.env.MODE === 'preview'
    ? lazy(() =>
        import('../../components/shared/PreviewDemoGate').then((m) => ({
          default: m.PreviewDemoGate,
        })),
      )
    : null;

/**
 * Completely separate Admin Portal Login at /chit/admin/login.
 * Never linked from Public Website or Member Portal navigation.
 */
export function AdminLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = adminLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError('Enter a valid administrator email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await adminLogin(parsed.data);
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in as Administrator.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-brand-forest flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-1.5">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-card bg-brand-emerald border border-brand-gold/40 text-brand-gold mx-auto">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold pt-2">
            MAGIZH SMART CHIT
          </p>
          <h1 className="text-2xl font-bold text-white">Administrator Portal</h1>
          <p className="text-xs text-white/70">
            Restricted access. All approvals and changes are recorded in immutable audit history.
          </p>
        </div>

        <Card className="space-y-5">
          {error && <Alert tone="danger">{error}</Alert>}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <Input
              label="Administrator Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@magizhgroups.in"
            />
            <Input
              label="Password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter administrator password"
            />
            <Button type="submit" variant="forest" size="lg" fullWidth disabled={submitting}>
              {submitting ? 'Authenticating...' : 'Sign In to Admin Portal'}
            </Button>
          </form>

          {PreviewDemoGate && (
            <Suspense fallback={null}>
              <PreviewDemoGate portal="admin" />
            </Suspense>
          )}
        </Card>
      </div>
    </div>
  );
}
