import { type InputHTMLAttributes, forwardRef, useId } from 'react';
import { cn } from '../../utils/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, id, className, required, ...props }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="text-sm font-medium text-brand-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-semantic-danger" aria-hidden="true">
              *
            </span>
          )}
        </label>
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={Boolean(error)}
          className={cn(
            'min-h-[44px] w-full rounded-control border bg-brand-surface px-3.5 text-sm text-brand-ink placeholder:text-brand-muted/70 transition-colors',
            error
              ? 'border-semantic-danger focus:border-semantic-danger'
              : 'border-brand-border hover:border-brand-emerald/50 focus:border-brand-emerald',
            className,
          )}
          {...props}
        />
        {error ? (
          <p className="text-xs font-medium text-semantic-danger" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-brand-muted">{hint}</p>
        ) : null}
      </div>
    );
  },
);

Input.displayName = 'Input';
