import { type ReactNode } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../utils/cn';

export type StatTone = 'emerald' | 'forest' | 'gold' | 'warning' | 'danger' | 'neutral';

interface StatCardProps {
  label: string;
  value: ReactNode;
  helper?: string;
  icon?: ReactNode;
  tone?: StatTone;
  className?: string;
}

const toneRing: Record<StatTone, string> = {
  emerald: 'bg-brand-emerald-soft text-brand-emerald',
  forest: 'bg-brand-forest text-white',
  gold: 'bg-brand-gold-soft text-brand-ink border border-brand-gold/40',
  warning: 'bg-semantic-warning-soft text-semantic-warning',
  danger: 'bg-semantic-danger-soft text-semantic-danger',
  neutral: 'bg-brand-cream text-brand-muted',
};

export function StatCard({
  label,
  value,
  helper,
  icon,
  tone = 'emerald',
  className,
}: StatCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'rounded-card bg-brand-surface border border-brand-border p-4 sm:p-5 shadow-card flex flex-col justify-between gap-3',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs sm:text-[13px] font-medium text-brand-muted leading-snug">
          {label}
        </span>
        {icon && (
          <span
            className={cn(
              'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
              toneRing[tone],
            )}
          >
            {icon}
          </span>
        )}
      </div>
      <div>
        <div className="text-xl sm:text-2xl font-bold text-brand-ink tracking-tight tabular-currency">
          {value}
        </div>
        {helper && <p className="mt-1 text-xs text-brand-muted leading-relaxed">{helper}</p>}
      </div>
    </motion.div>
  );
}
