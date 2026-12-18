import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Award,
  BarChart3,
  Bell,
  ClipboardCheck,
  CreditCard,
  FilePlus2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import type { AuthenticatedAdminView } from '@magizh/shared';
import { adminLogout, fetchAdminSession } from '../../services/authApi';
import { SlideSidebar, type SidebarNavItem } from './SlideSidebar';

export interface AdminPortalContext {
  admin: AuthenticatedAdminView;
}

export function useAdminContext(): AdminPortalContext {
  return useOutletContext<AdminPortalContext>();
}

const ADMIN_MENU_ROUTES: Array<{ id: string; path: string; title: string }> = [
  { id: 'dashboard', path: '/admin', title: 'Admin Dashboard' },
  { id: 'plans', path: '/admin/plans', title: 'Chit Plan Management' },
  { id: 'create-plan', path: '/admin/plans/new', title: 'Create New Plan' },
  { id: 'activations', path: '/admin/activations', title: 'Plan Activation Requests' },
  { id: 'members', path: '/admin/members', title: 'Member Management' },
  { id: 'payments', path: '/admin/payments', title: 'Payment Verification' },
  { id: 'allocations', path: '/admin/allocations', title: 'Seat / Prize Allocation' },
  { id: 'referrals', path: '/admin/referrals', title: 'Referral Management' },
  { id: 'commissions', path: '/admin/commissions', title: 'Commission Management' },
  { id: 'reports', path: '/admin/reports', title: 'Reports' },
  { id: 'notifications', path: '/admin/notifications', title: 'Notifications' },
  { id: 'audit', path: '/admin/audit', title: 'Admin Audit History' },
  { id: 'settings', path: '/admin/settings', title: 'Settings' },
];

function resolveAdminSection(pathname: string): { id: string; title: string } {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/admin' || clean === '') return { id: 'dashboard', title: 'Admin Dashboard' };
  if (clean === '/admin/plans/new') return { id: 'create-plan', title: 'Create New Plan' };
  if (clean.startsWith('/admin/plans/') && clean.endsWith('/edit')) {
    return { id: 'plans', title: 'Edit Chit Plan (Versioned)' };
  }
  const match = ADMIN_MENU_ROUTES.slice(1).find(
    (item) => clean === item.path || (item.id !== 'create-plan' && clean.startsWith(`${item.path}/`)),
  );
  return match ?? { id: 'dashboard', title: 'Admin Dashboard' };
}

/**
 * Admin Portal Shell — strictly obeys Master Blueprint Part 8:
 * - Separate authentication at /chit/admin/login.
 * - SINGLE slide-out Deep Forest Sidebar ONLY with all 14 exact items.
 * - Zero bottom navigation, zero duplicate menus, displays ONLY selected section.
 */
export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-session'],
    queryFn: fetchAdminSession,
    retry: false,
  });

  useEffect(() => {
    if (!isLoading && (isError || !data?.admin)) {
      navigate('/admin/login', { replace: true });
    }
  }, [isLoading, isError, data, navigate]);

  if (isLoading || !data?.admin) {
    return (
      <div className="min-h-screen bg-brand-cream flex items-center justify-center p-6">
        <p className="text-sm font-medium text-brand-muted">Verifying Administrator Session...</p>
      </div>
    );
  }

  const { admin } = data;
  const active = resolveAdminSection(location.pathname);

  const sidebarItems: SidebarNavItem[] = [
    { id: 'dashboard', label: 'Admin Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
    { id: 'plans', label: 'Chit Plan Management', icon: <FileSpreadsheet className="h-4 w-4" /> },
    { id: 'create-plan', label: 'Create New Plan', icon: <FilePlus2 className="h-4 w-4" /> },
    { id: 'activations', label: 'Plan Activation Requests', icon: <ClipboardCheck className="h-4 w-4" /> },
    { id: 'members', label: 'Member Management', icon: <Users className="h-4 w-4" /> },
    { id: 'payments', label: 'Payment Verification', icon: <CreditCard className="h-4 w-4" /> },
    { id: 'allocations', label: 'Seat / Prize Allocation', icon: <Award className="h-4 w-4" /> },
    { id: 'referrals', label: 'Referral Management', icon: <Users className="h-4 w-4" /> },
    { id: 'commissions', label: 'Commission Management', icon: <Wallet className="h-4 w-4" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="h-4 w-4" /> },
    { id: 'audit', label: 'Admin Audit History', icon: <History className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
    { id: 'logout', label: 'Logout', icon: <LogOut className="h-4 w-4" /> },
  ];

  async function handleSelect(id: string) {
    if (id === 'logout') {
      await adminLogout();
      queryClient.removeQueries({ queryKey: ['admin-session'] });
      queryClient.clear();
      navigate('/admin/login', { replace: true });
      return;
    }
    const target = ADMIN_MENU_ROUTES.find((m) => m.id === id);
    if (target) navigate(target.path);
  }

  return (
    <div className="min-h-screen bg-brand-cream text-brand-ink flex flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-forest text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin portal menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-forest-light text-white hover:bg-brand-emerald transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-gold truncate">
                MAGIZH SMART CHIT · Admin Portal
              </p>
              <h1 className="text-sm sm:text-base font-bold text-white truncate">{active.title}</h1>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-gold/40 bg-brand-forest-light px-3 py-1 text-xs font-semibold text-brand-gold shrink-0">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{admin.roleName}</span>
            <span className="sm:hidden">ADMIN</span>
          </span>
        </div>
      </header>

      <SlideSidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        portalLabel={`${admin.fullName}`}
        items={sidebarItems}
        activeId={active.id}
        onSelect={handleSelect}
        footerNote={`Signed in as ${admin.email}`}
      />

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet context={{ admin } satisfies AdminPortalContext} />
      </main>
    </div>
  );
}
