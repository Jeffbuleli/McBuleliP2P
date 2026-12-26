"use client";

import { CommunityEngagementMcbPicker } from "@/components/community/community-engagement-mcb-picker";

/** Tip bar on posts / profiles — McB amounts. */
export function CommunityTipBpBar({
  fr,
  disabled,
  balanceMcb,
  onTip,
}: {
  fr: boolean;
  disabled?: boolean;
  balanceMcb?: number | null;
  onTip: (amount: number) => Promise<void>;
}) {
  return (
    <CommunityEngagementMcbPicker
      fr={fr}
      balanceMcb={balanceMcb ?? null}
      disabled={disabled}
      label={fr ? "Tip McB" : "Tip McB"}
      onPick={onTip}
    />
  );
}