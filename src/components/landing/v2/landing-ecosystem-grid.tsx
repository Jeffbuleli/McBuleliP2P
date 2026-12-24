"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/components/i18n-provider";
import { SessionAppLink } from "@/components/landing/session-app-link";
import { ECOSYSTEM_PILLARS } from "@/lib/landing-ecosystem-showcase";
import type { Messages } from "@/i18n/messages";

function PillarLink({
  href,
  external,
  className,
  children,
}: {
  href: string;
  external?: boolean;
  className: string;
  children: ReactNode;
}) {
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  if (href.startsWith("/app")) {
    return (
      <SessionAppLink href={href} className={className}>
        {children}
      </SessionAppLink>
    );
  }
  return (
    <Link href={href} prefetch={false} className={className}>
      {children}
    </Link>
  );
}

export function LandingEcosystemGrid() {
  const { t } = useI18n();

  return (
    <section id="ecosystem" className="scroll-mt-24 bg-white px-4 py-14 sm:px-6 sm:py-16">
      <div className="mx-auto max-w-7xl">
        <EcosystemSectionHeader t={t} />

        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ECOSYSTEM_PILLARS.map((pillar) => (
            <li key={pillar.id}>
              <PillarLink
                href={pillar.href}
                external={pillar.external}
                className="group flex h-full flex-col rounded-2xl border border-stone-200/90 bg-[#fafaf9] p-5 transition duration-300 hover:-translate-y-0.5 hover:border-[#305F33]/30 hover:shadow-[0_20px_50px_-28px_rgba(48,95,51,0.55)]"
              >
                <span
                  className="inline-flex w-fit rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-white"
                  style={{ backgroundColor: pillar.accent }}
                >
                  {t(pillar.tagKey)}
                </span>
                <h3 className="mt-3 text-lg font-bold text-stone-900 group-hover:text-[#305F33]">
                  {t(pillar.titleKey)}
                </h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-stone-600">{t(pillar.descKey)}</p>
                <span className="mt-4 text-xs font-bold text-[#305F33] opacity-80 group-hover:opacity-100">
                  {t("landing_eco_cta")} →
                </span>
              </PillarLink>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function EcosystemSectionHeader({
  t,
}: {
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
}) {
  return (
    <div className="max-w-2xl">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#305F33]">
        {t("landing_ecosystem_eyebrow")}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
        {t("landing_ecosystem_heading")}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:text-base">{t("landing_ecosystem_sub")}</p>
    </div>
  );
}