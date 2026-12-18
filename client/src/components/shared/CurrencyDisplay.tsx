import { formatINRFromPaise, type FormatINROptions } from '@magizh/shared';
import { cn } from '../../utils/cn';

interface CurrencyDisplayProps extends FormatINROptions {
  paise: number;
  className?: string;
}

/**
 * Standardized INR currency display enforcing tabular numerals and Indian grouping.
 */
export function CurrencyDisplay({
  paise,
  showDecimals,
  includeSymbol = true,
  className,
}: CurrencyDisplayProps) {
  return (
    <span className={cn('tabular-currency whitespace-nowrap', className)}>
      {formatINRFromPaise(paise, { showDecimals, includeSymbol })}
    </span>
  );
}
