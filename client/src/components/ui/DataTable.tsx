import { type ReactNode } from 'react';
import { cn } from '../../utils/cn';

export interface DataColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  render: (row: T) => ReactNode;
  hideOnMobileCard?: boolean;
}

interface DataTableProps<T> {
  columns: DataColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  emptyMessage?: string;
  className?: string;
}

/**
 * Responsive Fintech DataTable:
 * - Desktop (md+): clean bordered table with aligned tabular columns.
 * - Mobile (<md): automatic stacked card layout so 360px viewports never suffer horizontal clipping.
 */
export function DataTable<T>({
  columns,
  data,
  rowKey,
  emptyMessage = 'No records available.',
  className,
}: DataTableProps<T>) {
  if (data.length === 0) {
    return (
      <div className="rounded-card border border-brand-border bg-brand-surface p-8 text-center text-sm text-brand-muted">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={cn('w-full', className)}>
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-card border border-brand-border bg-brand-surface shadow-card">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-brand-border bg-brand-cream/70">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={cn(
                    'px-4 py-3 text-xs font-semibold uppercase tracking-wide text-brand-muted whitespace-nowrap',
                    col.align === 'right' && 'text-right',
                    col.align === 'center' && 'text-center',
                  )}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/80">
            {data.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-brand-cream/40 transition-colors">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={cn(
                      'px-4 py-3.5 text-brand-ink align-middle',
                      col.align === 'right' && 'text-right tabular-currency',
                      col.align === 'center' && 'text-center',
                    )}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked Card Layout (<768px) */}
      <div className="flex flex-col gap-3 md:hidden">
        {data.map((row) => (
          <div
            key={rowKey(row)}
            className="rounded-card border border-brand-border bg-brand-surface p-4 shadow-card space-y-2.5"
          >
            {columns
              .filter((c) => !c.hideOnMobileCard)
              .map((col) => (
                <div key={col.key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-xs font-medium text-brand-muted">{col.header}</span>
                  <div className="text-right font-medium text-brand-ink tabular-currency">
                    {col.render(row)}
                  </div>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
