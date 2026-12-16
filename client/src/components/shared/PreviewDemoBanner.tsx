import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, RotateCcw } from 'lucide-react';
import { resetPreviewDemoState } from '../../preview/previewDemoData';

/**
 * Unmistakable top ribbon rendered ONLY when import.meta.env.MODE === 'preview'.
 * Tree-shaken completely out of production builds.
 */
export function PreviewDemoBanner() {
  const queryClient = useQueryClient();

  function handleReset() {
    resetPreviewDemoState();
    void queryClient.invalidateQueries();
  }

  return (
    <div
      role="status"
      className="bg-amber-950 text-amber-50 border-b border-amber-700/60 px-3 py-1.5 text-xs"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FlaskConical className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          <span className="font-semibold tracking-wide text-amber-200">PREVIEW / DEMO DATA</span>
          <span className="text-amber-100/85 truncate">
            Visual &amp; workflow inspection only · No real auth, UPI payments, or database writes.
          </span>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400/40 bg-amber-900/70 px-2 py-0.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-800 transition-colors"
        >
          <RotateCcw className="h-3 w-3" />
          Reset Sample Data
        </button>
      </div>
    </div>
  );
}
