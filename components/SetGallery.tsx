"use client";

import { CardTile } from "@enigmic-co/card-react";
import { galleryCaption, hasSeveralRegions, type GalleryRow } from "@/lib/set-pages";

// CardTile reads the toolkit context, so the gallery is a client component.
export function SetGallery({ rows }: { rows: GalleryRow[] }) {
  const showRegion = hasSeveralRegions(rows);
  return (
    <ul className="enigmic-card-result-list" aria-label="Printings in this set">
      {rows.map((row) => (
        <li key={row.printing.id} className="flex flex-col gap-1.5">
          <CardTile card={row.card} />
          <p className="m-0 px-1 text-xs text-muted-foreground">
            {galleryCaption(row, showRegion)}
          </p>
        </li>
      ))}
    </ul>
  );
}
