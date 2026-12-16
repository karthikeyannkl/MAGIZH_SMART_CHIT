import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, FlaskConical } from 'lucide-react';
import {
  enterPreviewAdminDemo,
  enterPreviewMemberDemo,
} from '../../preview/previewDemoInterceptor';
import { Button } from '../ui/Button';

interface PreviewDemoGateProps {
  portal: 'admin' | 'member';
}

/**
 * Preview-Only Demo Access Gate (rendered strictly when import.meta.env.MODE === 'preview').
 * Never embeds passwords or secrets in frontend code and never authenticates against
 * real Staging or Production accounts.
 */
export function PreviewDemoGate({ portal }: PreviewDemoGateProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const isAdmin = portal === 'admin';

  function handleEnterDemo() {
    if (isAdmin) {
      enterPreviewAdminDemo();
      queryClient.removeQueries({ queryKey: ['admin-session'] });
      navigate('/admin', { replace: true });
    } else {
      enterPreviewMemberDemo();
      queryClient.removeQueries({ queryKey: ['member-session'] });
      navigate('/member', { replace: true });
    }
  }

  return (
    <div className="rounded-card border border-amber-400/50 bg-amber-50 p-4 space-y-3 text-left">
      <div className="flex items-start gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-amber-200/80 text-amber-900">
          <FlaskConical className="h-4 w-4" />
        </span>
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
            Preview-Only Demo Access Gate
          </p>
          <p className="text-xs text-amber-950/85 leading-relaxed">
            This static preview uses clearly labelled <strong>SAMPLE / DEMO DATA</strong> stored
            only in your browser tab. No password is stored in frontend JavaScript — genuine
            password-protected login requires the connected backend API.
          </p>
        </div>
      </div>

      <Button
        type="button"
        variant={isAdmin ? 'cta' : 'primary'}
        size="md"
        fullWidth
        onClick={handleEnterDemo}
      >
        {isAdmin
          ? 'Enter Admin Portal Demo Preview'
          : 'Enter Member Portal Demo Preview (MG000001)'}
        <ArrowRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
