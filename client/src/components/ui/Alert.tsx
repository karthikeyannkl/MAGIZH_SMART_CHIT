import { type ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { cn } from '../../utils/cn';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}

const toneMap: Record<AlertTone, { wrapper: string; icon: ReactNode }> = {
  info: {
    wrapper: 'bg-brand-emerald-soft border-brand-emerald/25 text-brand-ink',
    icon: <Info className="h-4 w-4 text-brand-emerald shrink-0 mt-0.5" />,
  },
  success: {
    wrapper: 'bg-semantic-success-soft border-semantic-success/25 text-brand-ink',
    icon: <CheckCircle2 className="h-4 w-4 text-semantic-success shrink-0 mt-0.5" />,
  },
  warning: {
    wrapper: 'bg-semantic-warning-soft border-semantic-warning/30 text-brand-ink',
    icon: <AlertCircle className="h-4 w-4 text-semantic-warning shrink-0 mt-0.5" />,
  },
  danger: {
    wrapper: 'bg-semantic-danger-soft border-semantic-danger/25 text-brand-ink',
    icon: <ShieldAlert className="h-4 w-4 text-semantic-danger shrink-0 mt-0.5" />,
  },
};

export function Alert({ tone = 'info', title, children, className }: AlertProps) {
  const cfg = toneMap[tone];
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-control border p-3.5 text-sm leading-relaxed',
        cfg.wrapper,
        className,
      )}
    >
      {cfg.icon}
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold text-brand-ink mb-0.5">{title}</p>}
        <div className="text-brand-ink/85">{children}</div>
      </div>
    </div>
  );
}
