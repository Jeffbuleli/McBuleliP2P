/** Public ecosystem pillars for mcbuleli.com vitrine (FR/EN keys in i18n). */

export type EcosystemPillar = {
  id: string;
  href: string;
  external?: boolean;
  titleKey:
    | "landing_eco_mcbuleli_t"
    | "landing_eco_africa_t"
    | "landing_eco_ngemba_t"
    | "landing_eco_hackathon_t"
    | "landing_eco_avec_t"
    | "landing_eco_formation_t";
  descKey:
    | "landing_eco_mcbuleli_d"
    | "landing_eco_africa_d"
    | "landing_eco_ngemba_d"
    | "landing_eco_hackathon_d"
    | "landing_eco_avec_d"
    | "landing_eco_formation_d";
  tagKey:
    | "landing_eco_mcbuleli_tag"
    | "landing_eco_africa_tag"
    | "landing_eco_ngemba_tag"
    | "landing_eco_hackathon_tag"
    | "landing_eco_avec_tag"
    | "landing_eco_formation_tag";
  accent: string;
};

export const ECOSYSTEM_PILLARS: EcosystemPillar[] = [
  {
    id: "mcbuleli",
    href: "/app",
    titleKey: "landing_eco_mcbuleli_t",
    descKey: "landing_eco_mcbuleli_d",
    tagKey: "landing_eco_mcbuleli_tag",
    accent: "#305F33",
  },
  {
    id: "africa-insight",
    href: "https://www.africa-insight.org",
    external: true,
    titleKey: "landing_eco_africa_t",
    descKey: "landing_eco_africa_d",
    tagKey: "landing_eco_africa_tag",
    accent: "#1a4d3e",
  },
  {
    id: "ngemba",
    href: "https://ngemba-rdc.org",
    external: true,
    titleKey: "landing_eco_ngemba_t",
    descKey: "landing_eco_ngemba_d",
    tagKey: "landing_eco_ngemba_tag",
    accent: "#6b2d3c",
  },
  {
    id: "hackathon",
    href: "/hackathon",
    titleKey: "landing_eco_hackathon_t",
    descKey: "landing_eco_hackathon_d",
    tagKey: "landing_eco_hackathon_tag",
    accent: "#e07a2f",
  },
  {
    id: "avec",
    href: "/app/wallet/groups",
    titleKey: "landing_eco_avec_t",
    descKey: "landing_eco_avec_d",
    tagKey: "landing_eco_avec_tag",
    accent: "#244a27",
  },
  {
    id: "formation",
    href: "/nov26",
    titleKey: "landing_eco_formation_t",
    descKey: "landing_eco_formation_d",
    tagKey: "landing_eco_formation_tag",
    accent: "#305F33",
  },
];