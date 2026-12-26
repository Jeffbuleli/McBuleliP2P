"use client";

import { CopyValueButton } from "@/components/profile/profile-id-copy";
import { truncateMiddle } from "@/lib/truncate-middle";

export function McbPiCopyValue({
  value,
  copyLabel,
  copiedLabel,
}: {
  value: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-[11px] text-amber-950" title={value}>
        {truncateMiddle(value)}
      </span>
      <CopyValueButton
        value={value}
        copyLabel={copyLabel}
        copiedLabel={copiedLabel}
        variant="light"
      />
    </div>
  );
}