import { formatMcBDeltaFromLegacyBp, formatMcBFromLegacyBpPoints } from "./format-count";

export function mcbGrantToastFromLegacyBp(
  bp: number,
  locale: "en" | "fr",
): string {
  return formatMcBDeltaFromLegacyBp(bp, locale, "+");
}

/** CTA suffix e.g. "(+0.2 McB)" from legacy BP grant size. */
export function mcbGrantCtaSuffix(
  legacyBp: number,
  locale: "en" | "fr",
): string {
  const label = formatMcBFromLegacyBpPoints(legacyBp, locale);
  return `(+${label})`;
}

export function mcbGrantStatusPostedToast(bp: number, fr: boolean): string {
  const localeTag = fr ? "fr" : "en";
  if (bp <= 0) return fr ? "Statut publié" : "Status posted";
  const delta = formatMcBDeltaFromLegacyBp(bp, localeTag, "+");
  return fr ? `${delta} - statut publié !` : `${delta} - status posted!`;
}