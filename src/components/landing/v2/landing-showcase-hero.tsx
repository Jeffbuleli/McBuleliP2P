"use client";

import Link from "next/link";
import { LandingEcosystemIllustration } from "@/components/landing/landing-ecosystem-illustration";
import { LandingHeroCta } from "@/components/landing/v2/landing-hero-cta";
import { useI18n } from "@/components/i18n-provider";

export function LandingShowcaseHero() {
  const { t } = useI18n();

  return (
    <section className="relative overflow-hidden bg-[#fafaf9] px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-10">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_60%_at_50%_-10%,rgba(48,95,51,0.12),transparent_55%)]"
        aria-hidden
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)] lg:gap-14">
        <div className="max-w-xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#305F33]">
            {t("landing_vitrine_eyebrow")}
          </p>
          <h1 className="mt-3 text-balance text-3xl font-extrabold leading-[1.08] tracking-tight text-stone-900 sm:text-4xl lg:text-[2.65rem]">
            {t("landing_vitrine_hero_title")}
          </h1>
          <p className="mt-4 text-pretty text-base leading-relaxed text-stone-600 sm:text-lg">
            {t("landing_vitrine_hero_sub")}
          </p>
          <LandingHeroCta />
          <Link
            href="#ecosystem"
            className="mt-4 inline-flex text-sm font-semibold text-[#305F33] underline-offset-4 hover:underline"
          >
            {t("landing_vitrine_cta_discover")} ↓
          </Link>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:mx-0 lg:max-w-none" aria-hidden>
          <div className="rounded-[1.75rem] border border-stone-200/80 bg-white p-3 shadow-[0_32px_80px_-40px_rgba(48,95,51,0.45)] ring-1 ring-stone-100 sm:p-4">
            <LandingEcosystemIllustration className="h-auto w-full" />
          </div>
        </div>
      </div>
    </section>
  );
}