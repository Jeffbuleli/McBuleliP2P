"use client";

import Image from "next/image";
import Link from "next/link";
import { useI18n } from "@/components/i18n-provider";
import type { Messages } from "@/i18n/messages";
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
  const marqueeRow = [...tiles, ...tiles];

  return (
    <section
      id="partners"
      className="scroll-mt-24 border-t border-stone-200/80 bg-[#132016] px-0 py-10 sm:py-12"
      aria-labelledby="hackathon-partners-title"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <HackathonPartnersHeader t={t} />
      </div>

      <div
        className="landing-partners-marquee relative mt-8 overflow-hidden py-2"
        style={{
          maskImage:
            "linear-gradient(to right, transparent, black 6%, black 94%, transparent)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent, black 6%, black 94%, transparent)",
        }}
      >
        <div className="landing-partners-marquee-track flex w-max items-center gap-5 px-4 sm:gap-8">
          {marqueeRow.map((logo, i) => {
            const { tile, img } = partnerLogoTileStyles(logo, "badge");
            return (
              <Link
                key={`${logo.id}-${i}`}
                href={logo.href}
                prefetch={false}
                className="group flex w-[7.5rem] shrink-0 flex-col items-center gap-2 sm:w-[8.5rem]"
                title={logo.name}
              >
                <span
                  className={`flex h-11 w-[6.75rem] items-center justify-center overflow-hidden rounded-lg ring-1 ring-white/10 transition group-hover:ring-[#e07a2f]/40 sm:h-12 sm:w-28 ${logo.tileBgClass} ${tile}`}
                >
                  <Image
                    src={logo.logoUrl}
                    alt=""
                    width={112}
                    height={44}
                    className={img}
                    unoptimized
                  />
                </span>
                <span className="max-w-full truncate text-center text-[10px] font-semibold text-stone-400 group-hover:text-[#c5e8d0]">
                  {logo.name}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      <p className="mx-auto mt-6 max-w-xl px-4 text-center text-[11px] text-stone-500">
        {t("landing_hackathon_partners_footnote")}
      </p>
    </section>
  );
}

function HackathonPartnersHeader({ t }: { t: (key: keyof Messages) => string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#e07a2f]">
        {t("landing_hackathon_partners_eyebrow")}
      </p>
      <h2
        id="hackathon-partners-title"
        className="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl"
      >
        {t("landing_hackathon_partners_heading")}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-stone-400">{t("landing_hackathon_partners_sub")}</p>
    </div>
  );
}