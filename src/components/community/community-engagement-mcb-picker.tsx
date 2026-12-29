"use client";

import { useState } from "react";
import { IconMcB } from "@/components/community/community-icons";
import { COMMUNITY_ENGAGEMENT_MCB_AMOUNTS } from "@/lib/community/engagement-mcb-config";

/** McB packs for like / comment / tip (filtered by balance). */
export function CommunityEngagementMcbPicker({
  fr,
  balanceMcb,
  disabled,
  label,
  selectedAmount,
  instantPick,
  onPick,
  onSelect,
}: {
  fr: boolean;
  balanceMcb: number | null;
  disabled?: boolean;
  label?: string;
  /** Highlight active pack (comment composer). */
  selectedAmount?: number | null;
  /** If false, buttons only call onSelect (then confirm elsewhere). */
  instantPick?: boolean;
  onPick: (amount: number) => void | Promise<void>;
  onSelect?: (amount: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const bal = balanceMcb ?? 0;

  const send = async (amount: number) => {
    if (disabled || busy || bal + 1e-9 < amount) return;
    onSelect?.(amount);
    if (instantPick === false) return;
    setBusy(true);
    try {
      await onPick(amount);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-[10px] font-bold uppercase tracking-wide text-[#a8a29e]">
        {label ?? (fr ? "Offrir (McB)" : "Offer (McB)")}
      </span>
      {COMMUNITY_ENGAGEMENT_MCB_AMOUNTS.map((n) => {
        const affordable = bal + 1e-9 >= n;
        return (
          <button
            key={n}
            type="button"
            disabled={disabled || busy || !affordable}
            aria-label={fr ? `Offrir ${n} McB` : `Offer ${n} McB`}
            onClick={() => void send(n)}
            className={`inline-flex min-h-[32px] min-w-[44px] items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-bold tabular-nums active:scale-95 disabled:opacity-35 ${
              selectedAmount === n
                ? "border-[#991b1b] bg-[#fde8e8] text-[#991b1b] ring-1 ring-[#991b1b]/30"
                : "border-[#fde8e8] bg-white text-[#991b1b]"
            }`}
          >
            <IconMcB size={14} />
            {n}
          </button>
        );
      })}
    </div>
  );
}