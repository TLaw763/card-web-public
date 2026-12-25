import { getBanStatusClass } from "@enigmic-co/card-react";
import { useId } from "react";
import type { HistoryFormatSection } from "@/lib/legality-history";

function formatDate(value: string): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
}

/**
 * How the card's status changed on each format's lists (card-api A1), newest
 * first. Below the card: the Format status table shows only the current one.
 */
export function CardLegalityHistory({ sections }: { sections: HistoryFormatSection[] }) {
  const headingId = useId();
  const anyDerived = sections.some((section) =>
    section.periods.some((period) => period.derived),
  );

  return (
    <section aria-labelledby={headingId} className="mt-8">
      <h2 id={headingId} className="mb-3 text-lg font-semibold tracking-tight">
        Ban list history
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {sections.map((section) => (
          <section
            key={section.format}
            aria-label={`${section.label} history`}
            className="rounded-lg border border-border/60 bg-card p-4"
          >
            <h3 className="text-sm font-semibold">{section.label}</h3>
            {section.periods.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">Not on any list yet.</p>
            ) : (
              <ol className="m-0 mt-3 list-none space-y-2.5 p-0">
                {section.periods.map((period) => (
                  <li
                    key={period.from}
                    className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"
                  >
                    {period.banStatus ? (
                      <span
                        className={`enigmic-domain-badge ${getBanStatusClass(period.banStatus)}`}
                      >
                        {period.label}
                      </span>
                    ) : (
                      <span className="text-sm font-medium">{period.label}</span>
                    )}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {period.until
                        ? `${formatDate(period.from)} – ${formatDate(period.until)}`
                        : `since ${formatDate(period.from)}`}
                      {period.derived ? " *" : ""}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>
      {anyDerived ? (
        <p className="mt-3 text-xs text-muted-foreground">
          * Built from the Advanced list, not published by Konami as a separate list.
        </p>
      ) : null}
    </section>
  );
}
