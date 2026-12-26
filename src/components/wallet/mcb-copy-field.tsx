"use client";

import { CopyValueButton } from "@/components/profile/profile-id-copy";
import { truncateMiddle } from "@/lib/truncate-middle";

export function McbCopyField({
  value,
  copyLabel,
  copiedLabel,
  variant = "default",
}: {
  value: string;
  copyLabel: string;
  copiedLabel: string;
  variant?: "default" | "treasury";
}) {
  const shell =
    variant === "treasury"
      ? "ring-2 ring-emerald-500/80 border-emerald-300 bg-emerald-50/90"
      : "border-[color:var(--fd-border)] bg-[color:var(--fd-surface)]";
  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 ${shell}`}
    >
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