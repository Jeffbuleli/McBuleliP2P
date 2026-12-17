"use client";

import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/components/i18n-provider";
import { partnerLogoTileStyles } from "@/lib/hackathon/partner-logo-display";
import { hackathonFeaturedPartners } from "@/lib/hackathon/event-content";

/** Poster kit: no Binance on public vitrine. */
const HIDDEN_IDS = new Set(["binance"]);

const EXTRA_POSTER_PARTNERS = [
  {
    id: "tyts",
    name: "TYTS",
    logoUrl: "/partners/tyts-yts-logo.jpg",
    href: "/hackathon",
    tileBgClass: "bg-white",
    fit: "contain" as const,
    shape: "square-bleed" as const,
    imageScaleClass: "scale-[1.08]",
  },
  {
    id: "ista",
    name: "ISTA Réalités",
    logoUrl: "/partners/ista-realites-logo.jpg",
    href: "/hackathon",
    tileBgClass: "bg-white",
    fit: "contain" as const,
    shape: "square-bleed" as const,
    imageScaleClass: "scale-[1.06]",
  },
];

export function LandingHackathonPartners() {
  const { t } = useI18n();
  const featured = hackathonFeaturedPartners().filter((p) => !HIDDEN_IDS.has(p.id));
  const tiles = [...featured, ...EXTRA_POSTER_PARTNERS];

  return (
    <section
      id="partners"
      className="scroll-mt-24 border-t border-stone-200/80 bg-[#fafaf9] px-4 py-14 sm:px-6 sm:py-16"
    >
      <div className="mx-auto max-w-7xl">
        <HackathonPartnersHeader t={t} />

        <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 lg:gap-4">
          {tiles.map((logo) => {
            const { tile, img } = partnerLogoTileStyles(logo, "ecosystem");
            return (
              <li key={logo.id}>
                <Link
                  href={logo.href}
                  prefetch={false}
                  className="group block rounded-2xl transition hover:opacity-95"
                  title={logo.name}
                >
                  <div
                    className={`flex items-center justify-center overflow-hidden rounded-2xl ${logo.tileBgClass} ${tile}`}
                  >
                    <Image
                      src={logo.logoUrl}
                      alt=""
                      width={160}
                      height={64}
                      className={img}
                      unoptimized
                    />
                  </div>
                  <p className="mt-2 truncate text-center text-[11px] font-semibold text-stone-500 group-hover:text-[#305F33]">
                    {logo.name}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>

        <p className="mt-8 text-center text-xs text-stone-400">{t("landing_hackathon_partners_footnote")}</p>
      </div>
    </section>
  );
}

function HackathonPartnersHeader({ t }: { t: (k: string) => string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e07a2f]">
        {t("landing_hackathon_partners_eyebrow")}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
        {t("landing_hackathon_partners_heading")}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-stone-600 sm:text-base">
        {t("landing_hackathon_partners_sub")}
      </p>
    </div>
  );
}