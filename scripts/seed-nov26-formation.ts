/**
 * Upsert hackathon edition for mcbuleli.com/nov26 (formation en ligne, 50 USD).
 *
 *   npx tsx scripts/seed-nov26-formation.ts
 */
import { eq } from "drizzle-orm";
import { getDb, hackathonEditions } from "../src/db";
import { emptyStats, defaultProgram } from "../src/lib/hackathon/constants";
import { NOV26_EDITION_SLUG } from "../src/lib/hackathon/editions";

async function main() {
  const db = getDb();
  const slug = NOV26_EDITION_SLUG;

  const program = [
    {
      day: 1,
      titleFr: "27 nov. · Votre cas",
      titleEn: "Nov 27 · Your case",
      itemsFr: [
        "Poser le besoin et le périmètre de trois soirées",
        "Méthode commune : Cursor, Claude, Codex",
        "Choisir écran, texte, voix ou API selon le cas",
      ],
      itemsEn: [
        "Name the need and a three-evening scope",
        "Shared method: Cursor, Claude, Codex",
        "Pick screen, text, voice, or API for the case",
      ],
    },
    {
      day: 2,
      titleFr: "28 nov. · Construire le vôtre",
      titleEn: "Nov 28 · Build yours",
      itemsFr: [
        "Itérer sur votre projet",
        "Techniques au moment où elles servent",
        "Le livrable reste celui du participant",
      ],
      itemsEn: [
        "Iterate on your project",
        "Techniques when they help",
        "The deliverable stays the participant's",
      ],
    },
    {
      day: 3,
      titleFr: "29 nov. · Démo",
      titleEn: "Nov 29 · Demo",
      itemsFr: [
        "Montrer ce que vous avez, même incomplet",
        "Dire la suite",
        "Avantages apprenants (X, xAI, Cursor)",
      ],
      itemsEn: [
        "Show what you have, even if unfinished",
        "Name what is next",
        "Learner perks (X, xAI, Cursor)",
      ],
    },
  ];

  const payload = {
    slug,
    nameFr: "Formation IA · Nov 2026",
    nameEn: "AI Training · Nov 2026",
    taglineFr:
      "Formation pratique — développeurs, entrepreneurs et équipes (Cursor, Claude, Codex).",
    taglineEn:
      "Hands-on training — developers, entrepreneurs, and teams (Cursor, Claude, Codex).",
    startDate: new Date("2026-11-27T18:30:00.000Z"),
    endDate: new Date("2026-11-29T21:30:00.000Z"),
    venue: "Google Meet",
    city: "En ligne",
    country: "CD",
    maxSeats: 120,
    priceDay1Usd: "50",
    priceFullUsd: "50",
    status: "open" as const,
    featured: false,
    program: program.length ? program : defaultProgram(),
    prizes: [],
    gallery: [],
    displayStats: emptyStats(),
    coverImage: "/events/nov26/affiche.png",
    softMaxTeams: 12,
    targetTeamSize: 1,
    updatedAt: new Date(),
  };

  const [existing] = await db
    .select({ id: hackathonEditions.id })
    .from(hackathonEditions)
    .where(eq(hackathonEditions.slug, slug))
    .limit(1);

  if (existing) {
    await db
      .update(hackathonEditions)
      .set(payload)
      .where(eq(hackathonEditions.id, existing.id));
    console.log(`Updated edition ${slug} (${existing.id})`);
  } else {
    const [inserted] = await db
      .insert(hackathonEditions)
      .values({ ...payload, createdAt: new Date() })
      .returning({ id: hackathonEditions.id });
    console.log(`Created edition ${slug} (${inserted?.id})`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
