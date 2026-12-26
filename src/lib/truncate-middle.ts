/** Public display of long ids (Stellar G…, tx hashes). */
export function truncateMiddle(
  value: string,
  head = 8,
  tail = 8,
  separator = ".....",
): string {
  const v = value.trim();
  if (v.length <= head + tail + separator.length) return v;
  return `${v.slice(0, head)}${separator}${v.slice(-tail)}`;
}