import type {
  CardApiLegalityHistory,
  CardApiLegalityHistoryPeriod,
} from "@enigmic-co/card-api-contracts";

/** The formats the history section shows, in the Format status table's order. */
export const HISTORY_FORMATS = [
  { format: "tcg_advanced", label: "Advanced" },
  { format: "tcg_traditional", label: "Traditional" },
  { format: "master_duel", label: "Master Duel" },
  { format: "genesys", label: "Genesys" },
] as const;

export type HistoryFormat = (typeof HISTORY_FORMATS)[number]["format"];

export interface HistoryPeriodRow {
  /** "Forbidden", "Limited", …, or "3 points" for Genesys. */
  label: string;
  /** Ban-status badge label, for the domain colour (none for Genesys points). */
  banStatus?: "Forbidden" | "Limited" | "Semi-Limited" | "Unlimited";
  from: string;
  /** null while in force. */
  until: string | null;
  /** Lists built from another format's (Traditional from Advanced). */
  derived: boolean;
}

export interface HistoryFormatSection {
  format: HistoryFormat;
  label: string;
  /** Newest first. */
  periods: HistoryPeriodRow[];
}

const BAN_LABELS = {
  forbidden: "Forbidden",
  limited: "Limited",
  semi_limited: "Semi-Limited",
  unlimited: "Unlimited",
} as const;

export function periodRow(period: CardApiLegalityHistoryPeriod): HistoryPeriodRow {
  const derived = period.source === "derived";
  const base = { from: period.effectiveFrom, until: period.effectiveUntil, derived };
  if (period.points !== undefined) {
    return { ...base, label: `${period.points} point${period.points === 1 ? "" : "s"}` };
  }
  if (period.status) {
    const banStatus = BAN_LABELS[period.status];
    return { ...base, label: banStatus, banStatus };
  }
  return { ...base, label: "Unknown" };
}

/** One format's periods, newest first; `undefined` input gives `undefined`. */
export function historySection(
  format: HistoryFormat,
  history: CardApiLegalityHistory | undefined,
): HistoryFormatSection | undefined {
  if (!history) {
    return undefined;
  }
  const label = HISTORY_FORMATS.find((entry) => entry.format === format)!.label;
  return { format, label, periods: history.periods.map(periodRow).reverse() };
}

/**
 * Worth a section only when some format has changed at least once: a card
 * that was always Unlimited (or always the same points) repeats the Format
 * status table.
 */
export function historyHasChanges(sections: readonly HistoryFormatSection[]): boolean {
  return sections.some((section) => section.periods.length > 1);
}
