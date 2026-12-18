import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Lock, Mail, MapPin, Menu, Phone, ShieldCheck, X } from 'lucide-react';
import { cn } from '../../utils/cn';

const PUBLIC_NAV_LINKS = [
  { to: '/', label: 'Home', end: true },
  { to: '/plans', label: 'Available Chit Plans', end: false },
  { to: '/how-it-works', label: 'How It Works', end: true },
  { to: '/benefits', label: 'Benefits', end: true },
  { to: '/terms', label: 'Terms & Conditions', end: true },
  { to: '/contact', label: 'Contact', end: true },
] as const;

export function PublicLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-brand-cream text-brand-ink">
      {/* Top Sticky Public Navigation */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5 min-w-0 group">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-control bg-brand-emerald border border-brand-gold/40 text-brand-gold font-bold text-base shadow-sm">
              M
            </span>
            <div className="min-w-0">
              <span className="block text-sm sm:text-base font-bold tracking-tight text-white truncate">
                MAGIZH SMART CHIT
              </span>
              <span className="block text-[11px] font-medium text-brand-gold/90 truncate">
                Transparent Chit Management
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Public website navigation" className="hidden lg:flex items-center gap-1">
            {PUBLIC_NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-control px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-brand-emerald text-white'
                      : 'text-white/85 hover:bg-brand-forest-light hover:text-white',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Desktop Member Login CTA + Mobile Menu Button */}
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-brand-gold/50 bg-brand-forest-light px-4 text-sm font-semibold text-white hover:bg-brand-emerald hover:border-brand-emerald transition-colors whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5 text-brand-gold" />
              Member Login
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex lg:hidden h-11 w-11 items-center justify-center rounded-control bg-brand-forest-light text-white hover:bg-brand-emerald transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Mobile menu">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-brand-forest/55 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative ml-auto z-10 flex h-full w-[290px] max-w-[85vw] flex-col bg-brand-forest text-white shadow-modal"
            >
              <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
                    MAGIZH SMART CHIT
                  </p>
                  <p className="text-sm font-semibold text-white">Public Menu</p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-control text-white/80 hover:bg-brand-forest-light hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
                {PUBLIC_NAV_LINKS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[44px] items-center rounded-control px-4 text-sm font-medium transition-colors',
                        isActive
                          ? 'bg-brand-emerald text-white'
                          : 'text-white/85 hover:bg-brand-forest-light hover:text-white',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                <div className="pt-3 mt-3 border-t border-white/10">
                  <Link
                    to="/login"
                    className="flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-brand-cta px-4 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors"
                  >
                    <Lock className="h-4 w-4" />
                    Member Login
                  </Link>
                </div>
              </nav>

              <div className="border-t border-white/10 px-5 py-3 text-xs text-white/65">
                Browse all published plans openly — no login required.
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Deep Forest Footer */}
      <footer className="border-t border-white/10 bg-brand-forest text-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-12">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald border border-brand-gold/40 text-brand-gold font-bold">
                  M
                </span>
                <div>
                  <p className="text-sm font-bold text-white">MAGIZH SMART CHIT</p>
                  <p className="text-xs text-brand-gold">magizhgroups.in/chit</p>
                </div>
              </div>
              <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                Structured, transparent chit plan schedules with Admin-verified ledgers, manual UPI
                accountability, and multi-plan flexibility under one member account.
              </p>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-brand-gold/30 bg-brand-forest-light px-3 py-1 text-xs text-brand-gold">
                <ShieldCheck className="h-3.5 w-3.5" />
                Verified Ledger Architecture
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-gold mb-3">
                Explore
              </h3>
              <ul className="space-y-2 text-sm text-white/80">
                <li>
                  <Link to="/" className="hover:text-white transition-colors">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/plans" className="hover:text-white transition-colors">
                    Available Chit Plans
                  </Link>
                </li>
                <li>
                  <Link to="/how-it-works" className="hover:text-white transition-colors">
                    How It Works
                  </Link>
                </li>
                <li>
                  <Link to="/benefits" className="hover:text-white transition-colors">
                    Benefits
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-gold mb-3">
                Governance &amp; Access
              </h3>
              <ul className="space-y-2 text-sm text-white/80">
                <li>
                  <Link to="/terms" className="hover:text-white transition-colors">
                    Terms &amp; Conditions
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-white transition-colors">
                    Contact &amp; Support
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Member Login
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2.5 text-sm text-white/80">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-brand-gold mb-3">
                Official Contact
              </h3>
              <p className="flex items-start gap-2">
                <Phone className="h-4 w-4 text-brand-gold shrink-0 mt-0.5" />
                <span>Support Desk: Mon–Sat, 9:30 AM – 6:30 PM IST</span>
              </p>
              <p className="flex items-start gap-2">
                <Mail className="h-4 w-4 text-brand-gold shrink-0 mt-0.5" />
                <span>chit-support@magizhgroups.in</span>
              </p>
              <p className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-brand-gold shrink-0 mt-0.5" />
                <span>Tamil Nadu, India · Independent portal at magizhgroups.in/chit</span>
              </p>
            </div>
          </div>

          <div className="mt-8 border-t border-white/10 pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-white/65">
            <p>© {new Date().getFullYear()} MAGIZH SMART CHIT. All rights reserved.</p>
            <p>
              Disclosure: All installment and prize figures reflect Admin-published plan schedules.
              No guaranteed investment returns or automated bank debits.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
