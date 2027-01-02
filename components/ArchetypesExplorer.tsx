"use client";

import Link from "next/link";
import { useCardToolkit } from "@enigmic-co/card-react";
import { Input } from "@/components/ui/input";
import type { CardApiArchetype } from "@enigmic-co/card-api-contracts";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ARCHETYPE_SORTS,
  ARCHETYPE_SORT_LABELS,
  archetypeDetailPath,
  filterArchetypes,
  hrefForArchetypesState,
  parseArchetypeSort,
  releaseYear,
  sortArchetypes,
  type ArchetypeSort,
} from "@/lib/archetypes";

const count = new Intl.NumberFormat("en-US").format;

interface ArchetypesExplorerProps {
  /** Every archetype, loaded on the server; filtering happens in the browser. */
  archetypes: CardApiArchetype[];
}

// No Suspense boundary: /archetypes renders per request, so useSearchParams is
// available on the server and the list goes straight into the HTML.
export function ArchetypesExplorer({ archetypes }: ArchetypesExplorerProps) {
  const searchParams = useSearchParams();
  const { navigation } = useCardToolkit();
  const urlQuery = searchParams.get("q") ?? "";
  const urlSort = parseArchetypeSort(searchParams.get("sort"));

  // The controls update at once; the URL follows, for typing after a short pause.
  // Back/forward changes the URL: follow it (state adjusted during render), but
  // not when it only catches up with `sent`: the visitor may have moved on.
  const [query, setQuery] = useState(urlQuery);
  const [sort, setSort] = useState(urlSort);
  const [seen, setSeen] = useState({ query: urlQuery, sort: urlSort });
  const [sent, setSent] = useState<{ query: string; sort: ArchetypeSort } | null>(null);
  if (seen.query !== urlQuery || seen.sort !== urlSort) {
    setSeen({ query: urlQuery, sort: urlSort });
    setSent(null);
    if (sent?.query !== urlQuery || sent.sort !== urlSort) {
      setQuery(urlQuery);
      setSort(urlSort);
    }
  }

  const navigate = useCallback(
    (next: { query: string; sort: ArchetypeSort }) => {
      setSent({ query: next.query.trim(), sort: next.sort });
      const href = hrefForArchetypesState(next);
      if (navigation.replace) {
        navigation.replace(href);
        return;
      }
      navigation.navigate(href);
    },
    [navigation],
  );

  useEffect(() => {
    const target = sent ?? { query: urlQuery.trim(), sort: urlSort };
    if (query.trim() === target.query && sort === target.sort) {
      return;
    }
    const timer = setTimeout(() => navigate({ query, sort }), 300);
    return () => clearTimeout(timer);
  }, [navigate, query, sent, sort, urlQuery, urlSort]);

  const shown = useMemo(
    () => sortArchetypes(filterArchetypes(archetypes, query), sort),
    [archetypes, query, sort],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">Find an archetype</span>
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Name or alias, e.g. Blue-Eyes"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm sm:w-48">
          <span className="font-medium">Sort</span>
          <select
            value={sort}
            onChange={(event) => {
              const next = parseArchetypeSort(event.target.value);
              setSort(next);
              navigate({ query, sort: next });
            }}
            className="h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {ARCHETYPE_SORTS.map((value) => (
              <option key={value} value={value}>
                {ARCHETYPE_SORT_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {shown.length === archetypes.length
          ? `${count(archetypes.length)} archetypes`
          : `${count(shown.length)} of ${count(archetypes.length)} archetypes`}
      </p>

      {shown.length > 0 ? (
        <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((archetype) => {
            const year = releaseYear(archetype.firstReleaseDate);
            return (
              <li key={archetype.id}>
                <Link
                  href={archetypeDetailPath(archetype)}
                  className="flex h-full items-baseline justify-between gap-3 rounded-lg border border-border/60 bg-card px-4 py-3 text-sm transition-colors hover:border-foreground/30"
                >
                  <span className="min-w-0 font-medium leading-snug">
                    {archetype.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {[
                      archetype.cardCount != null
                        ? `${count(archetype.cardCount)} card${archetype.cardCount === 1 ? "" : "s"}`
                        : null,
                      year ? `since ${year}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground">
          No archetype matches &ldquo;{query.trim()}&rdquo;.
        </p>
      )}
    </div>
  );
}
