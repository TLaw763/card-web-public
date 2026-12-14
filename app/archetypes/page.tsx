import type { Metadata } from "next";
import { ArchetypesExplorer } from "@/components/ArchetypesExplorer";
import { ARCHETYPES_PATH } from "@/lib/archetypes";
import { loadAllArchetypes } from "@/lib/catalog.server";
import { toUrlSearchParams } from "@/lib/search-url";

interface ArchetypesPageProps {
  // Read so the page renders per request with the list in its HTML. Catalog
  // data still comes from the data cache.
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  searchParams,
}: ArchetypesPageProps): Promise<Metadata> {
  const params = toUrlSearchParams(await searchParams);
  return {
    title: "Archetypes",
    description: "Every Yu-Gi-Oh archetype in the catalog, with its cards",
    alternates: { canonical: ARCHETYPES_PATH },
    robots: params.toString() ? { index: false, follow: true } : undefined,
  };
}

export default async function ArchetypesPage({ searchParams }: ArchetypesPageProps) {
  await searchParams;
  let archetypes;
  try {
    archetypes = await loadAllArchetypes();
  } catch (error) {
    console.warn("archetype list failed", error);
  }

  return (
    <div>
      <div className="mb-4">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Enigmic
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Archetypes</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Card families that support each other, with their cards and when they started.
        </p>
      </div>
      {archetypes ? (
        <ArchetypesExplorer archetypes={archetypes} />
      ) : (
        <p
          role="status"
          className="rounded-lg border border-border/60 bg-muted/40 p-4 text-sm text-muted-foreground"
        >
          The archetype list couldn&apos;t be loaded right now. The card catalog may be
          busy or offline; try again in a moment.
        </p>
      )}
    </div>
  );
}
