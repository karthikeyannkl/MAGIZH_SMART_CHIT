import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { motion } from 'motion/react';
import { cn } from '../../utils/cn';

export type ButtonVariant = 'primary' | 'cta' | 'forest' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-emerald text-white hover:bg-brand-emerald-dark border border-transparent shadow-sm',
  cta: 'bg-brand-cta text-white hover:bg-brand-cta-dark border border-transparent shadow-sm',
  forest: 'bg-brand-forest text-white hover:bg-brand-forest-light border border-transparent shadow-sm',
  secondary:
    'bg-brand-surface text-brand-ink border border-brand-border hover:bg-brand-cream hover:border-brand-emerald/40',
  ghost: 'bg-transparent text-brand-ink hover:bg-brand-emerald-soft hover:text-brand-emerald',
  danger: 'bg-semantic-danger text-white hover:opacity-95 border border-transparent shadow-sm',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-[38px] px-3.5 text-sm',
  md: 'min-h-[44px] px-5 text-sm',
  lg: 'min-h-[48px] px-6 text-base',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', fullWidth = false, disabled, children, ...props }, ref) => {
    return (
      <motion.button
        ref={ref}
        whileTap={disabled ? undefined : { scale: 0.985 }}
        transition={{ duration: 0.12 }}
        disabled={disabled}
        className={cn(
          'inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed select-none',
          variantClasses[variant],
          sizeClasses[size],
          fullWidth && 'w-full',
          className,
        )}
        {...(props as Record<string, unknown>)}
      >
        {children}
      </motion.button>
    );
  },
);

Button.displayName = 'Button';
