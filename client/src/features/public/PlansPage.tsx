import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal } from 'lucide-react';
import { fetchPublishedPlans } from '../../services/publicApi';
import { Alert } from '../../components/ui/Alert';
import { PlanCard } from '../../components/shared/PlanCard';

export function PlansPage() {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const { data: plans = [], isLoading, isError } = useQuery({
    queryKey: ['public-plans'],
    queryFn: () => fetchPublishedPlans(),
  });

  const categories = useMemo(() => {
    const unique = Array.from(new Set(plans.map((p) => p.category)));
    return ['all', ...unique];
  }, [plans]);

  const filteredPlans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return plans.filter((plan) => {
      if (selectedCategory !== 'all' && plan.category !== selectedCategory) return false;
      if (!q) return true;
      const text = `${plan.name} ${plan.planCode} ${plan.category} ${plan.shortDescription}`.toLowerCase();
      return text.includes(q);
    });
  }, [plans, search, selectedCategory]);

  const hasIllustrative = plans.some((p) => p.isIllustrativeDevCatalog);

  return (
    <div className="pb-16">
      {/* Page Header */}
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-gold">
            Open Public Catalog · No Login Required
          </p>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
            Available Chit Plans
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-2xl leading-relaxed">
            Compare all published MAGIZH SMART CHIT plans side by side. Click{' '}
            <strong className="text-white">View Details</strong> on any plan to inspect the full
            month-by-month installment and prize schedule before requesting activation.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-8 space-y-6">
        {hasIllustrative && (
          <Alert tone="info" title="Live Catalog Notice">
            Admin-published plans appear here automatically alongside starter catalog entries.
            Manage or close starter plans anytime from the Administrator Portal.
          </Alert>
        )}

        {/* Search & Category Filter Bar */}
        <div className="rounded-card border border-brand-border bg-brand-surface p-4 shadow-card flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search plan name, code, or duration..."
              aria-label="Search available chit plans"
              className="min-h-[44px] w-full rounded-control border border-brand-border bg-brand-surface pl-10 pr-4 text-sm text-brand-ink placeholder:text-brand-muted/70 focus:border-brand-emerald"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted mr-1">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Category:
            </span>
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[38px] rounded-full px-3.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-brand-emerald text-white'
                      : 'bg-brand-cream text-brand-ink border border-brand-border hover:bg-brand-emerald-soft'
                  }`}
                >
                  {cat === 'all' ? 'All Plans' : cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Plans Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-[400px] animate-pulse rounded-card border border-brand-border bg-brand-surface"
              />
            ))}
          </div>
        ) : isError ? (
          <Alert tone="danger" title="Error Loading Plans">
            Unable to load published plans from the API. Please refresh or try again shortly.
          </Alert>
        ) : filteredPlans.length === 0 ? (
          <Alert tone="warning" title="No Matching Plans">
            No published plans matched your current filter. Try clearing your search or selecting{' '}
            <strong>All Plans</strong>.
          </Alert>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {filteredPlans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
