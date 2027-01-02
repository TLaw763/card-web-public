import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CardGrid } from "@/components/CardGrid";
import {
  ARCHETYPES_PATH,
  archetypeDetailPath,
  requestedArchetypePath,
} from "@/lib/archetypes";
import { loadArchetypePageData } from "@/lib/catalog.server";
import { searchParamsSuffix } from "@/lib/detail-url";
import { hrefForArchetype, toUrlSearchParams } from "@/lib/search-url";

interface ArchetypePageProps {
  // `archetypeId` is the uuid; `slug` is the name in the URL, never used to
  // look the archetype up.
  params: Promise<{ archetypeId: string; slug?: string[] }>;
  // `inName=1` lists only cards with the archetype in their own name.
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

function readInName(query: Record<string, string | string[] | undefined>): boolean {
  return toUrlSearchParams(query).get("inName") === "1";
}

function cardsLabel(n: number): string {
  return `${count(n)} card${n === 1 ? "" : "s"}`;
}

export async function generateMetadata({
  params,
  searchParams,
}: ArchetypePageProps): Promise<Metadata> {
  const [{ archetypeId }, query] = await Promise.all([params, searchParams]);
  const inName = readInName(query);
  const data = await loadArchetypePageData(archetypeId, inName);
  if (!data) {
    return { title: "Archetype not found", robots: { index: false } };
  }
  const { archetype } = data;
  const description =
    archetype.cardCount != null
      ? `The ${archetype.name} archetype: ${cardsLabel(archetype.cardCount)} in the Yu-Gi-Oh card catalog.`
      : `The ${archetype.name} archetype in the Yu-Gi-Oh card catalog.`;
  return {
    title: `${archetype.name} (archetype)`,
    description,
    alternates: { canonical: archetypeDetailPath(archetype) },
    robots: inName ? { index: false, follow: true } : undefined,
    openGraph: {
      title: archetype.name,
      description,
      url: archetypeDetailPath(archetype),
    },
  };
}

export default async function ArchetypePage({
  params,
  searchParams,
}: ArchetypePageProps) {
  const [{ archetypeId, slug }, query] = await Promise.all([params, searchParams]);
  const inName = readInName(query);
  const data = await loadArchetypePageData(archetypeId, inName);
  if (!data) {
    notFound();
  }

  // One URL per archetype: a missing or out-of-date slug gets a 308.
  const { archetype, cards, truncated } = data;
  const canonical = archetypeDetailPath(archetype);
  if (requestedArchetypePath(archetypeId, slug) !== canonical) {
    permanentRedirect(`${canonical}${searchParamsSuffix(query)}`);
  }

  const firstRelease = formatDate(archetype.firstReleaseDate);
  const facts = [
    archetype.cardCount != null
      ? { label: "Cards", value: count(archetype.cardCount) }
      : null,
    archetype.inNameCardCount != null
      ? { label: `Named “${archetype.name}”`, value: count(archetype.inNameCardCount) }
      : null,
    archetype.supportCount != null
      ? { label: "Cards that support it", value: count(archetype.supportCount) }
      : null,
    firstRelease ? { label: "First released", value: firstRelease } : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null);

  // The name filter only helps when some members don't carry the name.
  const offerNameFilter =
    archetype.inNameCardCount != null &&
    archetype.cardCount != null &&
    archetype.inNameCardCount < archetype.cardCount;
  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm transition-colors ${
      active
        ? "bg-muted font-medium text-foreground"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="space-y-6">
      <p>
        <Link
          href={ARCHETYPES_PATH}
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          ← All archetypes
        </Link>
      </p>

      <header>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Archetype
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{archetype.name}</h1>
        {archetype.aliases.length > 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">
            Also called {archetype.aliases.join(", ")}
          </p>
        ) : null}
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

      <section aria-labelledby="archetype-cards" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="archetype-cards" className="text-lg font-semibold tracking-tight">
            Cards
          </h2>
          <Link
            href={hrefForArchetype(archetype.name)}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Filter these in Browse →
          </Link>
        </div>
        {offerNameFilter ? (
          <nav aria-label="Which cards" className="flex flex-wrap gap-1">
            <Link
              href={canonical}
              aria-current={inName ? undefined : "page"}
              className={tabClass(!inName)}
            >
              All members
            </Link>
            <Link
              href={`${canonical}?inName=1`}
              aria-current={inName ? "page" : undefined}
              className={tabClass(inName)}
            >
              Named &ldquo;{archetype.name}&rdquo;
            </Link>
          </nav>
        ) : null}

        {cards === undefined ? (
          <p
            role="status"
            className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground"
          >
            The cards couldn&apos;t be loaded right now.{" "}
            <Link href={hrefForArchetype(archetype.name)} className="underline">
              Search for them in Browse
            </Link>{" "}
            instead.
          </p>
        ) : cards.length === 0 ? (
          <p className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground">
            No cards in the catalog yet.
          </p>
        ) : (
          <>
            <CardGrid cards={cards} />
            {truncated ? (
              <p className="text-sm text-muted-foreground">
                Showing the first {count(cards.length)}.{" "}
                <Link href={hrefForArchetype(archetype.name)} className="underline">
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
