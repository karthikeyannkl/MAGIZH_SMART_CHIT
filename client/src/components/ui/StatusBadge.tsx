import { cn } from '../../utils/cn';

export type FinancialStatus =
  | 'APPROVED'
  | 'ACTIVE'
  | 'PUBLISHED'
  | 'PENDING'
  | 'REJECTED'
  | 'DRAFT'
  | 'CLOSED'
  | 'ARCHIVED'
  | 'SUSPENDED';

const statusConfig: Record<FinancialStatus, { label: string; styles: string; dot: string }> = {
  APPROVED: {
    label: 'Approved',
    styles: 'bg-semantic-success-soft text-semantic-success border-semantic-success/20',
    dot: 'bg-semantic-success',
  },
  ACTIVE: {
    label: 'Active',
    styles: 'bg-brand-emerald-soft text-brand-emerald border-brand-emerald/20',
    dot: 'bg-brand-emerald',
  },
  PUBLISHED: {
    label: 'Published',
    styles: 'bg-brand-emerald-soft text-brand-emerald border-brand-emerald/20',
    dot: 'bg-brand-emerald',
  },
  PENDING: {
    label: 'Pending Verification',
    styles: 'bg-semantic-warning-soft text-semantic-warning border-semantic-warning/25',
    dot: 'bg-semantic-warning',
  },
  REJECTED: {
    label: 'Rejected',
    styles: 'bg-semantic-danger-soft text-semantic-danger border-semantic-danger/20',
    dot: 'bg-semantic-danger',
  },
  SUSPENDED: {
    label: 'Suspended',
    styles: 'bg-semantic-danger-soft text-semantic-danger border-semantic-danger/20',
    dot: 'bg-semantic-danger',
  },
  DRAFT: {
    label: 'Draft',
    styles: 'bg-brand-cream text-brand-muted border-brand-border',
    dot: 'bg-brand-muted',
  },
  CLOSED: {
    label: 'Closed',
    styles: 'bg-brand-cream text-brand-muted border-brand-border',
    dot: 'bg-brand-muted',
  },
  ARCHIVED: {
    label: 'Archived',
    styles: 'bg-brand-cream text-brand-muted border-brand-border',
    dot: 'bg-brand-muted',
  },
};

interface StatusBadgeProps {
  status: FinancialStatus;
  labelOverride?: string;
  className?: string;
}

export function StatusBadge({ status, labelOverride, className }: StatusBadgeProps) {
  const cfg = statusConfig[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        cfg.styles,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} aria-hidden="true" />
      {labelOverride ?? cfg.label}
    </span>
  );
}
