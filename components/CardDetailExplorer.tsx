"use client";

import { ArtworkViewer } from "./ArtworkViewer";
import {
  CardToolkitProvider,
  CardDetailView,
  useCardToolkit,
  type CardDetailInitialData,
} from "@enigmic-co/card-react";
import type { CardDetailRulesState } from "@enigmic-co/card-search-core";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { CardHitBy } from "@/components/CardHitBy";
import { CardReferences } from "@/components/CardReferences";
import type { ReferencesSection } from "@/lib/card-references";
import type { HitBySection } from "@/lib/hit-by";
import {
  hrefForDetailRulesState,
  parseDetailRulesFromParams,
  type CardPathTarget,
} from "@/lib/detail-url";

interface CardDetailExplorerProps {
  /** The card's uuid (card-react matches initialData on it). */
  cardId: string;
  /** Builds the page URL when the rules picker changes (short id + slug). */
  card?: CardPathTarget;
  /** Loaded on the server so the card is in the page HTML. */
  initialData?: CardDetailInitialData;
  /** "Can be hit by" (D-087), shown right after the card text; omit to hide it. */
  hitBy?: HitBySection;
  /** Card references (A2), between the card text and "Can be hit by"; omit to hide. */
  references?: ReferencesSection;
}

// No Suspense boundary: the card page renders per request, so useSearchParams
// is available on the server and the card goes straight into the HTML.
export function CardDetailExplorer({
  cardId,
  card,
  initialData,
  hitBy,
  references,
}: CardDetailExplorerProps) {
  const searchParams = useSearchParams();
  const toolkit = useCardToolkit();
  const { navigation } = toolkit;

  const rulesState = useMemo(
    () => parseDetailRulesFromParams(searchParams),
    [searchParams],
  );

  const onRulesStateChange = useCallback(
    (next: CardDetailRulesState) => {
      const href = hrefForDetailRulesState(card ?? cardId, next);
      if (navigation.replace) {
        navigation.replace(href);
        return;
      }

      navigation.navigate(href);
    },
    [card, cardId, navigation],
  );

  return (
    <CardToolkitProvider
      {...toolkit}
      features={{
        ...toolkit.features,
        renderArtwork: (artwork, alt, image) => (
          <ArtworkViewer key={artwork.id} name={alt} artwork={artwork}>
            {image}
          </ArtworkViewer>
        ),
      }}
    >
      <CardDetailView
        cardId={cardId}
        rulesState={rulesState}
        onRulesStateChange={onRulesStateChange}
        initialData={initialData}
        afterCardText={
          references || hitBy ? (
            <>
              {references ? <CardReferences references={references} /> : null}
              {hitBy ? <CardHitBy section={hitBy} /> : null}
            </>
          ) : undefined
        }
      />
    </CardToolkitProvider>
  );
}
