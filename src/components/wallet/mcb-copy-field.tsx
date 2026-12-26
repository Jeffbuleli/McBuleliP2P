"use client";

import { CopyValueButton } from "@/components/profile/profile-id-copy";
import { truncateMiddle } from "@/lib/truncate-middle";

export function McbCopyField({
  value,
  copyLabel,
  copiedLabel,
}: {
  value: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-[color:var(--fd-border)] bg-[color:var(--fd-surface)] px-3 py-2">
      <span className="min-w-0 font-mono text-[11px] text-[color:var(--fd-text)]" title={value}>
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