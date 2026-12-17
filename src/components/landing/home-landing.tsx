import { LandingFooter } from "@/components/landing/landing-footer";
import { LandingHackathonHero } from "@/components/landing/landing-hackathon-hero";
import { LandingEcosystemGrid } from "@/components/landing/v2/landing-ecosystem-grid";
import { LandingHackathonPartners } from "@/components/landing/v2/landing-hackathon-partners";
import { LandingNavbarV2 } from "@/components/landing/v2/landing-navbar-v2";
import { LandingShowcaseHero } from "@/components/landing/v2/landing-showcase-hero";

export function HomeLanding() {
  return (
    <div className="landing-v2 min-h-dvh bg-[#fafaf9] text-stone-900">
      <LandingNavbarV2 />

      <LandingShowcaseHero />

      <LandingEcosystemGrid />

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <LandingHackathonHero />
      </div>

      <LandingHackathonPartners />

      <LandingFooter />
    </div>
  );
}