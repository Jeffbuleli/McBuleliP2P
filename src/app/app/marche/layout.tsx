import type { ReactNode } from "react";
import "@/components/eavec-market/marche-world.css";

/** System font stack only — avoids next/font Google fetch failures in Docker builds. */
export default function MarcheWorldLayout({ children }: { children: ReactNode }) {
  return <div className="mk-world">{children}</div>;
}
