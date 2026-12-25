"use client";

import Link from "next/link";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { resolveCardImageUrl } from "@/lib/card-image";
import {
  popoverPosition,
  type HitBySection,
  type HitByTile,
  type PopoverPosition,
} from "@/lib/hit-by";

const POPOVER_WIDTH_PX = 288;

/**
 * "Can be hit by" (D-087): the hand traps that can hit this card's effects.
 * Hover, keyboard focus or the "What it hits" button shows which effects each
 * one hits and what happens; the tile links to the hand trap's card page.
 */
export function CardHitBy({ section }: { section: HitBySection }) {
  const headingId = useId();
  const { tiles } = section;

  return (
    // Inside card-react's detail column, right after the card text: styled
    // like its "Card text" section, with a grid that fits the column.
    <section className="enigmic-card-detail-section" aria-labelledby={headingId}>
      <h2 id={headingId} className="enigmic-card-detail-section-title">
        Can be hit by
      </h2>
      {tiles.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No hand traps hit this card&apos;s effects based on its text.
        </p>
      ) : (
        <ul
          className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 p-0"
          aria-label="Hand traps"
        >
          {tiles.map((tile) => (
            <HitByTileItem key={tile.id} tile={tile} />
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        Based on card text, not official rulings.
        {tiles.some((tile) => tile.checkRuling)
          ? " Hand traps marked “Check the ruling” depend on details the text doesn't settle."
          : null}
      </p>
    </section>
  );
}

function HitByTileItem({ tile }: { tile: HitByTile }) {
  const itemRef = useRef<HTMLLIElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const popoverId = useId();
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // Escape hides the details even while hovered or focused (WCAG 1.4.13);
  // leaving the tile resets it.
  const [dismissed, setDismissed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [position, setPosition] = useState<PopoverPosition | null>(null);
  const shown = !dismissed && (open || hovered || focused);

  // While hovered, Escape must work wherever focus is (often on <body>).
  useEffect(() => {
    if (!hovered) {
      return;
    }
    const onDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setDismissed(true);
      }
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [hovered]);

  // Fixed to the viewport, so the card column's scroll container (wide
  // screens) can't clip it; follows the tile while the page or column scrolls.
  useLayoutEffect(() => {
    if (!shown) {
      return;
    }
    const update = () => {
      const item = itemRef.current;
      const popover = popoverRef.current;
      const grid = item?.parentElement;
      if (item && grid && popover) {
        const bounds = grid.getBoundingClientRect();
        popover.style.width = Math.min(POPOVER_WIDTH_PX, bounds.width) + "px";
        setPosition(
          popoverPosition(
            item.getBoundingClientRect(),
            bounds,
            popover.getBoundingClientRect(),
            {
              width: document.documentElement.clientWidth,
              height: window.innerHeight,
            },
          ),
        );
      }
    };
    update();
    const observer = new ResizeObserver(update);
    const grid = itemRef.current?.parentElement;
    if (grid) observer.observe(grid);
    if (popoverRef.current) observer.observe(popoverRef.current);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [shown]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      setOpen(false);
      setDismissed(true);
    }
  };

  const onBlur = (event: FocusEvent<HTMLLIElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFocused(false);
      setOpen(false);
      setDismissed(false);
    }
  };

  const thumbnail =
    tile.thumbnailUrl && !imageFailed ? resolveCardImageUrl(tile.thumbnailUrl) : null;
  return (
    <li
      ref={itemRef}
      className="relative"
      onMouseEnter={() => setHovered(true)}
      onFocus={() => setFocused(true)}
      onMouseLeave={() => {
        setHovered(false);
        setDismissed(false);
      }}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      <Link
        href={tile.href}
        className="enigmic-card-tile enigmic-card-tile-link"
        aria-describedby={popoverId}
      >
        <div className="enigmic-card-tile-media">
          {thumbnail ? (
            // Straight from the image host, like card-react's tiles: next/image
            // would route every thumbnail through a Vercel function (D-021).
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="enigmic-card-tile-image"
              src={thumbnail}
              alt=""
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <div
              className="enigmic-card-tile-placeholder enigmic-card-tile-placeholder-muted"
              aria-hidden="true"
            >
              No image
            </div>
          )}
          {tile.checkRuling ? (
            <span className="absolute top-1.5 left-1.5 rounded-sm bg-warning-soft px-1.5 py-0.5 text-[0.625rem] font-semibold text-foreground">
              Check the ruling
            </span>
          ) : null}
        </div>
        <div className="enigmic-card-tile-body">
          <h3 className="enigmic-card-tile-title">{tile.name}</h3>
        </div>
      </Link>
      <button
        type="button"
        className="mt-1 w-full rounded-sm px-1 py-0.5 text-left text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        aria-expanded={open}
        aria-controls={popoverId}
        onClick={() => {
          setDismissed(false);
          setOpen((value) => !value);
        }}
      >
        What it hits
      </button>
      <div
        ref={popoverRef}
        id={popoverId}
        hidden={!shown}
        className="fixed z-50 rounded-md border border-border bg-popover p-3 text-sm text-popover-foreground shadow-lg"
        style={{
          maxHeight: "calc(100dvh - 2rem)",
          overflowY: "auto",
          maxWidth: "calc(100vw - 2rem)",
          top: position?.top ?? 0,
          left: position?.left ?? 0,
          visibility: position ? undefined : "hidden",
        }}
      >
        <ul className="space-y-2">
          {tile.effects.map((effect) => (
            <li key={effect.label}>
              <p className="line-clamp-4">
                <span className="font-semibold">{effect.label}:</span> {effect.text}
              </p>
              <p className="mt-0.5 font-medium">{effect.outcome}</p>
              {effect.checkRuling ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Check the ruling: {effect.checkRuling}.
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </li>
  );
}
