import { originalTheme } from "@/lib/theme";

// Route-level loading state (app/**/loading.tsx): shown at once while the
// server renders the next page, so a click never looks ignored. It fills the
// screen so the footer starts below the fold: on a slow first load the page
// streams in after it, and a short placeholder made the footer jump
// (Lighthouse CLS 0.36 on /browse and /sets, 2026-10-13).
export function PageLoading({ label, rows = false }: { label: string; rows?: boolean }) {
  if (originalTheme) {
    return (
      <div className="min-h-[100svh]" role="status">
        <span className="sr-only">{label}</span>
        <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
          <div className="h-10 w-1/2 max-w-sm rounded-lg bg-muted" />
          <div className="h-20 rounded-xl bg-card" />
          {rows ? (
            <div className="divide-y divide-border rounded-xl bg-card">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="flex justify-between gap-3 p-4">
                  <div className="h-5 w-1/2 rounded bg-muted" />
                  <div className="h-5 w-1/4 rounded bg-muted" />
                </div>
              ))}
            </div>
          ) : (
            <div className="enigmic-card-result-list">
              {Array.from({ length: 12 }, (_, index) => (
                <div key={index} className="rounded-xl bg-card p-3">
                  <div className="aspect-[5/7] rounded-md bg-muted" />
                  <div className="mt-3 h-4 w-3/4 rounded bg-muted" />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="min-h-[100svh] py-16" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm text-muted-foreground">
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground motion-reduce:animate-none"
        />
        {label}
      </div>
    </div>
  );
}
