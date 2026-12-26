import type { Locale } from "@/i18n/locale";
import { CANONICAL_PRODUCTION_ORIGIN } from "@/lib/app-url";

export const SEO_KEYWORDS = [
  "McBuleli",
  "USDT",
  "crypto wallet Africa",
  "P2P escrow",
  "mobile money",
  "DR Congo",
  "RDC",
  "Kinshasa",
  "Pi Network",
  "AVEC savings",
  "staking USDT",
  "buy USDT Africa",
  "Orange Money",
  "M-Pesa",
  "Airtel Money",
  "fintech Africa",
  "crypto RDC",
  "crypto Kinshasa",
  "USDT mobile money RDC",
  "P2P Congo",
  "communauté crypto RDC",
  "trading crypto Afrique",
] as const;

/** Seed hashtags for public Community SEO / sitemap. */
export const COMMUNITY_SEO_TAGS = [
  "p2p",
  "usdt",
  "crypto",
  "rdc",
  "kinshasa",
  "pi",
  "orangemoney",
  "mpesa",
  "airtel",
  "avec",
  "trading",
  "signal",
  "learn",
  "local",
] as const;

type HomeSeoCopy = {
  title: string;
  description: string;
  ogTitle: string;
  heading: string;
  intro: string;
  bullets: string[];
  regions: string;
};

const HOME_SEO: Record<Locale, HomeSeoCopy> = {
  en: {
    title: "McBuleli - Ecosystem showcase | Finance, media & innovation in Africa",
    description:
      "mcbuleli.com is the front door to McBuleli App, Africa Insight, Ngemba, eAVEC savings, and the Kinshasa AI Hackathon - Africa-built fintech and impact products.",
    ogTitle: "McBuleli - Ecosystem showcase",
    heading: "Built for DR Congo & Africa",
    intro:
      "One ecosystem: wallet and P2P app, policy media, protection tech, community savings, and hackathon programmes rooted in Kinshasa and the wider region.",
    bullets: [
      "USDT & Pi wallet with deposit, withdraw and history",
      "P2P marketplace with escrow until mobile money is confirmed",
      "Fixed-term staking, AVEC village savings and liquidity pool",
      "AI trading bots, futures, options and verified KYC (Didit)",
      "Human support - available 24/7 for DR Congo and the wider region",
    ],
    regions:
      "Serving users in DR Congo (RDC), East Africa, West Africa and the diaspora - Orange Money, M-Pesa, Airtel Money and bank transfers where supported.",
  },
  fr: {
    title: "McBuleli - Vitrine écosystème | Finance, médias & innovation en Afrique",
    description:
      "mcbuleli.com ouvre la porte vers McBuleli App, Africa Insight, Ngemba, l'épargne eAVEC et le Hackathon IA à Kinshasa - produits fintech et impact nés en Afrique.",
    ogTitle: "McBuleli - Vitrine écosystème",
    heading: "Conçu pour la RDC & l'Afrique",
    intro:
      "Un écosystème : app wallet et P2P, médias d'analyse, tech de protection, épargne collective et hackathon ancrés à Kinshasa et dans la région.",
    bullets: [
      "Portefeuille USDT & Pi - dépôt, retrait et historique",
      "Marketplace P2P avec escrow jusqu'à confirmation du mobile money",
      "Staking à terme fixe, épargne AVEC et pool de liquidité",
      "Bots IA, futures, options et KYC vérifié (Didit)",
      "Support humain - disponible 24h/24 pour la RDC et la région",
    ],
    regions:
      "Utilisateurs en RDC, Afrique de l'Est, Afrique de l'Ouest et diaspora - Orange Money, M-Pesa, Airtel Money et virements selon disponibilité.",
  },
};

export function homeSeoCopy(locale: Locale): HomeSeoCopy {
  return HOME_SEO[locale];
}

export function organizationJsonLd(locale: Locale) {
  const copy = homeSeoCopy(locale);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${CANONICAL_PRODUCTION_ORIGIN}/#organization`,
        name: "McBuleli",
        url: CANONICAL_PRODUCTION_ORIGIN,
        logo: `${CANONICAL_PRODUCTION_ORIGIN}/brand/logo-512.png`,
        description: copy.description,
        areaServed: [
          { "@type": "Country", name: "Democratic Republic of the Congo" },
          { "@type": "Place", name: "Africa" },
        ],
        sameAs: ["https://x.com/McBuleli"],
      },
      {
        "@type": "WebSite",
        "@id": `${CANONICAL_PRODUCTION_ORIGIN}/#website`,
        url: CANONICAL_PRODUCTION_ORIGIN,
        name: "McBuleli",
        description: copy.description,
        publisher: { "@id": `${CANONICAL_PRODUCTION_ORIGIN}/#organization` },
        inLanguage: ["en", "fr"],
      },
      {
        "@type": "FinancialService",
        "@id": `${CANONICAL_PRODUCTION_ORIGIN}/#service`,
        name: "McBuleli",
        url: CANONICAL_PRODUCTION_ORIGIN,
        description: copy.description,
        areaServed: [
          { "@type": "Country", name: "Democratic Republic of the Congo" },
          { "@type": "Place", name: "Africa" },
        ],
        serviceType: [
          "Cryptocurrency wallet",
          "P2P trading",
          "Mobile money integration",
          "Group savings",
          "Staking",
        ],
      },
    ],
  };
}

export const PUBLIC_SITEMAP_PATHS = [
  "",
  "/about",
  "/whitepaper",
  "/contact",
  "/terms",
  "/privacy",
  "/help/mcb-pi",
  "/login",
  "/register",
  "/community",
  "/hackathon",
] as const;
