import { McBCompactIllustration } from "@/components/wallet/points-illustrations";

/** McB mark for balances and wallet lists (replaces BP text). */
export function McbUnitBadge({
  className = "h-5 w-5",
  size = "sm",
}: {
  className?: string;
  size?: "sm" | "md";
}) {
  const cn = size === "md" ? "h-6 w-6" : className;
  return <McBCompactIllustration className={cn} aria-hidden />;
}