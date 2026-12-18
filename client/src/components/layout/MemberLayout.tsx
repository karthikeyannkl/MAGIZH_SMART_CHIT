import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  Bell,
  Clock,
  CreditCard,
  FileSpreadsheet,
  HelpCircle,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import type { AuthenticatedMemberView } from '@magizh/shared';
import { fetchMemberSession, memberLogout } from '../../services/authApi';
import { fetchMemberNotifications } from '../../services/memberApi';
import { MemberNotificationsModal } from '../../features/member/MemberNotificationsModal';
import { SlideSidebar, type SidebarNavItem } from './SlideSidebar';

export interface MemberPortalContext {
  member: AuthenticatedMemberView;
}

export function useMemberContext(): MemberPortalContext {
  return useOutletContext<MemberPortalContext>();
}

const ROUTE_TO_MENU: Array<{ id: string; path: string; title: string }> = [
  { id: 'dashboard', path: '/member', title: 'Dashboard' },
  { id: 'plans', path: '/member/plans', title: 'My Chit Plans' },
  { id: 'payments', path: '/member/payments', title: 'Monthly Payments' },
  { id: 'payment-history', path: '/member/payment-history', title: 'Payment History' },
  { id: 'allocations', path: '/member/allocations', title: 'Seat / Prize Allocation' },
  { id: 'referrals', path: '/member/referrals', title: 'Referral Dashboard' },
  { id: 'commissions', path: '/member/commissions', title: 'Referral Commission Ledger' },
  { id: 'bank-details', path: '/member/bank-details', title: 'Bank Details' },
  { id: 'profile', path: '/member/profile', title: 'My Profile' },
  { id: 'support', path: '/member/support', title: 'Help & Support' },
];

function resolveActiveSection(pathname: string): { id: string; title: string } {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/member' || clean === '') return { id: 'dashboard', title: 'Dashboard' };
  const match = ROUTE_TO_MENU.slice(1).find(
    (item) => clean === item.path || clean.startsWith(`${item.path}/`),
  );
  return match ?? { id: 'dashboard', title: 'Dashboard' };
}

/**
 * Member Portal Shell — strictly obeys Master Blueprint Part 7:
 * - Completely separate from Public Website and Admin Portal.
 * - SINGLE slide-out Emerald/Deep Forest Sidebar ONLY.
 * - Zero bottom navigation, zero secondary menu bars, zero duplicated tabs.
 * - Displays ONLY the currently selected section.
 */
export function MemberLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-session'],
    queryFn: fetchMemberSession,
    retry: false,
  });

  const notificationsQuery = useQuery({
    queryKey: ['member-notifications'],
    queryFn: fetchMemberNotifications,
    enabled: Boolean(data?.member),
  });

  useEffect(() => {
    if (!isLoading && (isError || !data?.member)) {
      navigate('/login', { replace: true });
    }
  }, [isLoading, isError, data, navigate]);

  if (isLoading || !data?.member) {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center p-6">
        <p className="text-sm font-medium text-brand-muted">Loading Member Portal...</p>
      </div>
    );
  }

  const { member } = data;
  const active = resolveActiveSection(location.pathname);

  const sidebarItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    {
      id: 'plans',
      label: 'My Chit Plans',
      icon: <FileSpreadsheet className="h-4 w-4" />,
      badge: String(member.enrollments.length),
    },
    { id: 'payments', label: 'Monthly Payments', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'payment-history', label: 'Payment History', icon: <Clock className="h-4 w-4" /> },
    { id: 'allocations', label: 'Seat / Prize Allocation', icon: <Award className="h-4 w-4" /> },
    { id: 'referrals', label: 'Referral Dashboard', icon: <Users className="h-4 w-4" /> },
    { id: 'commissions', label: 'Referral Commission Ledger', icon: <Wallet className="h-4 w-4" /> },
    { id: 'bank-details', label: 'Bank Details', icon: <Landmark className="h-4 w-4" /> },
    { id: 'profile', label: 'My Profile', icon: <User className="h-4 w-4" /> },
    { id: 'support', label: 'Help & Support', icon: <HelpCircle className="h-4 w-4" /> },
    { id: 'logout', label: 'Logout', icon: <LogOut className="h-4 w-4" /> },
  ];

  async function handleSelect(id: string) {
    if (id === 'logout') {
      await memberLogout();
      queryClient.removeQueries({ queryKey: ['member-session'] });
      queryClient.clear();
      navigate('/login', { replace: true });
      return;
    }
    const target = ROUTE_TO_MENU.find((m) => m.id === id);
    if (target) {
      navigate(target.path);
    }
  }

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink flex flex-col">
      {/* Slim Header with Single Slide-Out Menu Trigger */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open member portal menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-forest-light text-white hover:bg-brand-emerald transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold truncate">
                MAGIZH SMART CHIT · Member Portal
              </p>
              <h1 className="text-sm sm:text-base font-bold text-white truncate">{active.title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Open notifications"
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-control border border-white/15 bg-brand-forest-light text-white hover:bg-brand-emerald transition-colors"
            >
              <Bell className="h-4 w-4" />
              {(notificationsQuery.data?.unreadCount ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-brand-cta px-1 py-0.5 text-[10px] font-bold leading-none text-white">
                  {notificationsQuery.data!.unreadCount > 99
                    ? '99+'
                    : notificationsQuery.data!.unreadCount}
                </span>
              )}
            </button>
            <span className="rounded-full border border-brand-gold/40 bg-brand-forest-light px-2.5 sm:px-3 py-1 font-mono text-xs font-semibold text-brand-gold">
              {member.memberCode}
            </span>
          </div>
        </div>
      </header>

      {/* Member Notification Center Modal (Preserves exact 11-item Sidebar) */}
      <MemberNotificationsModal
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={notificationsQuery.data?.notifications ?? []}
        unreadCount={notificationsQuery.data?.unreadCount ?? 0}
        isLoading={notificationsQuery.isLoading}
      />

      {/* Single Slide-Out Emerald/Forest Sidebar (All 11 Exact Items) */}
      <SlideSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        portalLabel={`${member.fullName} · ${member.memberCode}`}
        items={sidebarItems}
        activeId={active.id}
        onSelect={handleSelect}
        footerNote="Member Portal · Verified Ledger Access"
      />

      {/* Single Selected Section Viewport */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet context={{ member } satisfies MemberPortalContext} />
      </main>
    </div>
  );
}
