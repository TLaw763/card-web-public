import { lateModule } from "./late-module";

/** What the card dialog on Browse shows; not needed until a card is opened. */
export const cardPreview = lateModule(() => import("@/components/CardPreview"));
