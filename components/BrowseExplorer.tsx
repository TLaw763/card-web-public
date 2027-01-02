"use client";

import { BrowseCard } from "./BrowseCard";
import {
  CardToolkitProvider,
  CardExplorer,
  useCardToolkit,
  type CardExplorerInitialData,
} from "@enigmic-co/card-react";
import { type CardSearchState } from "@enigmic-co/card-search-core";
import { useSearchParams } from "next/navigation";
import { startTransition, useCallback, useEffect, useMemo, useOptimistic } from "react";
import { cardPreview } from "@/lib/card-preview";
import { whenIdle } from "@/lib/late-module";
import {
  BROWSE_PATH,
  hrefForSearchState,
  parseSearchStateFromParams,
} from "@/lib/search-url";

interface BrowseExplorerProps {
  /** First page loaded on the server so the results are in the page HTML. */
  initialData?: CardExplorerInitialData;
}

// No Suspense boundary: /browse renders per request, so useSearchParams is
// available on the server and the results go straight into the HTML.
export function BrowseExplorer({ initialData }: BrowseExplorerProps) {
  const searchParams = useSearchParams();
  const toolkit = useCardToolkit();
  const { navigation } = toolkit;

  // Next updates useSearchParams only once the server has rendered the new
  // address. Until then `query` holds what was chosen: the controls show it at
  // once, and a second choice adds to the first instead of replacing it.
  const [query, showQuery] = useOptimistic(searchParams.toString());
  const state = useMemo(
    () => parseSearchStateFromParams(new URLSearchParams(query)),
    [query],
  );

  const onStateChange = useCallback(
    (next: CardSearchState) => {
      const href = hrefForSearchState(next);
      startTransition(() => {
        showQuery(new URLSearchParams(href.slice(BROWSE_PATH.length)).toString());
        if (navigation.replace) {
          // The address at once: opening a card drops a render still on its way,
          // and Back has to return to these filters.
          window.history.replaceState(null, "", href);
          navigation.replace(href);
          return;
        }

        navigation.navigate(href);
      });
    },
    [navigation, showQuery],
  );

  // Opening a card is the next thing most people do here, so its preview comes
  // in right after the page. If that fails, the click tries again.
  useEffect(() => whenIdle(() => void cardPreview.load().catch(() => undefined)), []);

  return (
    <CardToolkitProvider
      {...toolkit}
      features={{
        ...toolkit.features,
        renderCardTile: (card, image) => <BrowseCard card={card} image={image} />,
      }}
    >
      <CardExplorer
        state={state}
        onStateChange={onStateChange}
        searchPath={BROWSE_PATH}
        defaultBrowse
        browseLayout
        infiniteScroll
        initialData={initialData}
      />
    </CardToolkitProvider>
  );
}
