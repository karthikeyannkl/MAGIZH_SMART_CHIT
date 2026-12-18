import { type ReactNode, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: ReactNode;
  badge?: string;
}

interface SlideSidebarProps {
  open: boolean;
  onClose: () => void;
  portalLabel: string;
  items: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  footerNote?: string;
}

/**
 * Single slide-out Emerald/Forest sidebar for Member and Admin Portals.
 * Blueprint Rule: No duplicate bottom navigation bar, no secondary tab strip.
 */
export function SlideSidebar({
  open,
  onClose,
  portalLabel,
  items,
  activeId,
  onSelect,
  footerNote,
}: SlideSidebarProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label={portalLabel}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-brand-forest/50 backdrop-blur-[2px]"
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-[280px] max-w-[85vw] flex-col bg-brand-forest text-white shadow-modal"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold">
                  MAGIZH SMART CHIT
                </p>
                <p className="text-sm font-semibold text-white">{portalLabel}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-control text-white/80 hover:bg-brand-forest-light hover:text-white transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {items.map((item) => {
                const isActive = item.id === activeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onClose();
                    }}
                    className={cn(
                      'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-control px-3.5 text-left text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-brand-emerald text-white shadow-sm'
                        : 'text-white/80 hover:bg-brand-forest-light hover:text-white',
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <span className="shrink-0 opacity-90">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge && (
                      <span className="rounded-full bg-brand-gold/20 px-2 py-0.5 text-[11px] font-semibold text-brand-gold">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {footerNote && (
              <div className="border-t border-white/10 px-5 py-3 text-xs text-white/65">
                {footerNote}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
