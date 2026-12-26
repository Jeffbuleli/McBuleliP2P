export const ASSISTANT_OPEN_EVENT = "mcbuleli:assistant-open";

export function openMcBuleliAssistant(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ASSISTANT_OPEN_EVENT));
}