"use client";

import { useState, type ReactNode } from "react";
import type { CardApiArtwork } from "@enigmic-co/card-api-contracts";
import { useCardToolkit } from "@enigmic-co/card-react";
import { Maximize2 } from "lucide-react";
import { CardDialog, dialogOrigin, type DialogOrigin } from "./CardDialog";

export function ArtworkViewer({
  artwork,
  name,
  children,
}: {
  artwork: CardApiArtwork;
  name: string;
  children: ReactNode;
}) {
  const { image } = useCardToolkit();
  const [origin, setOrigin] = useState<DialogOrigin | null>(null);
  const [zoom, setZoom] = useState(false);
  const [showArt, setShowArt] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const card =
    artwork.assets.find((a) => a.kind === "full") ??
    artwork.assets.find((a) => a.kind === "thumbnail");
  const art = artwork.assets.find((a) => a.kind === "cropped_art");
  const asset = (showArt ? art : card) ?? art ?? card;
  if (!asset || artwork.status === "suppressed" || artwork.status === "unavailable")
    return <>{children}</>;
  const src = image.resolveAssetUrl(asset.url);
  return (
    <>
      <button
        type="button"
        className="relative block w-full max-w-80 cursor-zoom-in rounded-lg"
        aria-haspopup="dialog"
        aria-label={"Enlarge " + name}
        onClick={(event) => {
          setShowArt(false);
          setZoom(false);
          setFailed(null);
          setOrigin(dialogOrigin(event));
        }}
      >
        {children}
        <span className="absolute right-2 bottom-2 rounded-full bg-card p-2 text-card-foreground shadow-md">
          <Maximize2 size={16} />
        </span>
      </button>
      {origin && (
        <CardDialog origin={origin} title={name} large onDismiss={() => setOrigin(null)}>
          <div className="flex flex-wrap items-center justify-center gap-2 p-2 text-sm">
            {card &&
              art &&
              ["Card", "Art"].map((title, i) => (
                <button
                  key={title}
                  type="button"
                  aria-pressed={showArt === (i === 1)}
                  onClick={() => {
                    setShowArt(i === 1);
                    setZoom(false);
                  }}
                  className="min-h-11 cursor-pointer rounded-md px-4 hover:bg-accent aria-pressed:bg-accent aria-pressed:font-semibold aria-pressed:ring-1 aria-pressed:ring-primary"
                >
                  {title}
                </button>
              ))}
            <button
              type="button"
              disabled={failed === src}
              className="min-h-11 cursor-pointer rounded-md border border-border px-4 hover:bg-muted"
              onClick={() => setZoom(!zoom)}
            >
              {zoom ? "Fit to screen" : "Zoom in"}
            </button>
          </div>
          <div
            key={src}
            className="h-[min(68dvh,calc(92dvh-8.5rem))] overflow-auto bg-muted"
          >
            {failed === src ? (
              <p role="alert" className="p-6 text-center text-foreground">
                Image unavailable
              </p>
            ) : (
              <button
                type="button"
                className={
                  zoom
                    ? "block min-w-full cursor-zoom-out"
                    : "block size-full cursor-zoom-in"
                }
                style={zoom ? { width: Math.max(asset.width, 960) } : undefined}
                aria-label={zoom ? "Reduce image" : "Magnify image"}
                onClick={() => setZoom(!zoom)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- Use the original image host asset at full resolution. */}
                <img
                  className={zoom ? "w-full" : "size-full object-contain"}
                  src={src}
                  alt={name + (asset === art ? " artwork" : " card")}
                  onError={() => setFailed(src)}
                />
              </button>
            )}
          </div>
        </CardDialog>
      )}
    </>
  );
}
