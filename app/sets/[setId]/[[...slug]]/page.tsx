import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CardGrid } from "@/components/CardGrid";
import { SetGallery } from "@/components/SetGallery";
import { loadSetPageData } from "@/lib/catalog.server";
import { searchParamsSuffix } from "@/lib/detail-url";
import { hrefForSetFilter } from "@/lib/search-url";
import { requestedSetPath, setCategoryLabel, setDetailPath } from "@/lib/set-pages";

interface SetPageProps {
  // `setId` is the set code ("LOB-EN"); `slug` is the name, never looked up.
  params: Promise<{ setId: string; slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const count = new Intl.NumberFormat("en-US").format;

function formatDate(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
}

export async function generateMetadata({ params }: SetPageProps): Promise<Metadata> {
  const { setId } = await params;
  const data = await loadSetPageData(setId);
  if (!data) {
    return { title: "Set not found", robots: { index: false } };
  }
  const { set } = data;
  const description = [
    set.name,
    set.codes[0] ? `(${set.codes[0]})` : null,
    set.cardCount != null ? `: ${count(set.cardCount)} cards` : null,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    title: set.name,
    description: `${description}, in the Yu-Gi-Oh card catalog.`,
    alternates: { canonical: setDetailPath(set) },
    openGraph: { title: set.name, url: setDetailPath(set) },
  };
}

export default async function SetPage({ params, searchParams }: SetPageProps) {
  const [{ setId, slug }, query] = await Promise.all([params, searchParams]);
  const data = await loadSetPageData(setId);
  if (!data) {
    notFound();
  }
  const { set, cards } = data;
  const canonical = setDetailPath(set);
  if (requestedSetPath(setId, slug) !== canonical) {
    permanentRedirect(`${canonical}${searchParamsSuffix(query)}`);
  }

  const code = set.codes[0];
  const browseHref = code ? hrefForSetFilter(code) : "/browse";
  const released = formatDate(set.releaseDate);
  const upcoming = set.status === "upcoming" || set.status === "announced";
  const facts = [
    set.cardCount != null ? { label: "Cards", value: count(set.cardCount) } : null,
    set.printingCount != null
      ? { label: "Printings", value: count(set.printingCount) }
      : null,
    released ? { label: upcoming ? "Release date" : "Released", value: released } : null,
    set.codes.length > 0 ? { label: "Set code", value: set.codes.join(", ") } : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null);
  const category = setCategoryLabel(set.category);

  return (
    <div className="space-y-6">
      <p>
        <Link
          href="/sets"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← All sets
        </Link>
      </p>

      <header>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          {[category ?? "Set", upcoming ? "Upcoming" : null].filter(Boolean).join(" · ")}
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{set.name}</h1>
        {facts.length > 0 ? (
          <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {facts.map((fact) => (
              <div
                key={fact.label}
                className="rounded-lg border border-border/60 bg-card px-4 py-3"
              >
                <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                <dd className="mt-1 text-lg font-semibold tabular-nums">{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </header>

      <section aria-labelledby="set-cards" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="set-cards" className="text-lg font-semibold tracking-tight">
            {cards?.kind === "gallery" ? "Printings" : "Cards"}
          </h2>
          <Link
            href={browseHref}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Filter these in Browse →
          </Link>
        </div>

        {cards === undefined ? (
          <p
            role="status"
            className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground"
          >
            The cards couldn&apos;t be loaded right now.{" "}
            <Link href={browseHref} className="underline">
              Search for them in Browse
            </Link>{" "}
            instead.
          </p>
        ) : cards.kind === "gallery" ? (
          cards.rows.length === 0 ? (
            <p className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground">
              {upcoming
                ? "The card list isn't out yet."
                : "No printings in the catalog yet."}
            </p>
          ) : (
            <>
              <SetGallery rows={cards.rows} />
              {cards.missing > 0 || cards.truncated ? (
                <p className="text-sm text-muted-foreground">
                  {cards.truncated
                    ? `Showing the first ${count(cards.rows.length)} printings. `
                    : `${count(cards.missing)} printing${cards.missing === 1 ? "" : "s"} couldn't be shown. `}
                  <Link href={browseHref} className="underline">
                    See the cards in Browse
                  </Link>
                  .
                </p>
              ) : null}
            </>
          )
        ) : cards.cards.length === 0 ? (
          <p className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground">
            {upcoming ? "The card list isn't out yet." : "No cards in the catalog yet."}
          </p>
        ) : (
          <>
            <CardGrid cards={cards.cards} />
            {cards.truncated ? (
              <p className="text-sm text-muted-foreground">
                Showing the first {count(cards.cards.length)}.{" "}
                <Link href={browseHref} className="underline">
                  See them all in Browse
                </Link>
                .
              </p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
