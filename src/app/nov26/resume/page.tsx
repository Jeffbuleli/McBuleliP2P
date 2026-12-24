import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LandingTopBar } from "@/components/landing/landing-top-bar";

export const metadata: Metadata = {
  title: "Matières · Vibe Coding | Formation IA",
  description:
    "Table des matières Vibe Coding, sur le modèle de la masterclass : définition, principes, outils, exemple, puis build et démo.",
  robots: { index: false, follow: false },
};

const TOC = [
  { id: "pourquoi", n: "1", label: "Pourquoi" },
  { id: "objectifs", n: "2", label: "Objectifs" },
  { id: "definition", n: "3", label: "Définition" },
  { id: "principes", n: "4", label: "Principes" },
  { id: "limites", n: "5", label: "Limites" },
  { id: "role", n: "6", label: "Rôle de l'IA" },
  { id: "outils", n: "7", label: "Outils" },
  { id: "exemple", n: "8", label: "Exemple" },
  { id: "pas", n: "9", label: "Premier pas" },
  { id: "suite", n: "10", label: "Suite" },
] as const;

export default function Nov26ResumePage() {
  return (
    <div className="min-h-dvh bg-[color:var(--hk-page,var(--fd-bg))]">
      <LandingTopBar authReturnPath="/nov26/resume" />
      <div className="sticky top-0 z-20 border-b border-[color:var(--hk-border,var(--fd-border))] bg-[color:var(--hk-page,var(--fd-bg))]/95 backdrop-blur">
        <div className="mx-auto max-w-lg px-4 py-2">
          <p className="text-[11px] font-bold leading-snug text-[color:var(--hk-text,var(--fd-text))]">
            L&apos;IA propose. Vous décidez.
          </p>
          <nav aria-label="Table des matières" className="mt-2 flex gap-1.5 overflow-x-auto pb-1">
            {TOC.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="shrink-0 rounded-full border border-[color:var(--hk-border,var(--fd-border))] bg-[color:var(--hk-surface,var(--fd-card))] px-2.5 py-1 text-[11px] font-bold text-[color:var(--hk-text,var(--fd-text))]"
              >
                {item.n} {item.label}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <main className="mx-auto max-w-lg px-4 py-6">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[color:var(--hk-accent,var(--fd-primary))]">
          Soirée 1 · 27 novembre · même ordre que la masterclass
        </p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-[color:var(--hk-text,var(--fd-text))]">
          Matières · Vibe Coding
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--hk-muted,var(--fd-muted))]">
          Boucle à répéter : cadrer, demander, générer, vérifier, avancer. Chacun sur son cas.
        </p>

        <ol className="mt-6 space-y-4">
          <Block id="pourquoi" n="1" title="Pourquoi maintenant" goal="Une idée devient testable.">
            <Step>Passer de l&apos;idée au prototype.</Step>
            <Step>Réduire le temps perdu : clarifier, générer, corriger.</Step>
            <Say>On code. On relit. On avance.</Say>
          </Block>

          <Block id="objectifs" n="2" title="Objectifs" goal="À la fin de la soirée, chacun a agi.">
            <Step>Définir le Vibe Coding.</Step>
            <Step>Choisir l&apos;outil selon la tâche.</Step>
            <Step>Faire une boucle sur son propre cas.</Step>
          </Block>

          <Block id="definition" n="3" title="Définition" goal="Guider l'IA, puis contrôler le résultat.">
            <Step>Intention : ce que l&apos;utilisateur doit accomplir.</Step>
            <Step>Contexte : contraintes, données, règles du cas.</Step>
            <Step>Validation : la preuve que ça tient.</Step>
            <Say>Ce n&apos;est pas coller une réponse. C&apos;est une collaboration contrôlée.</Say>
          </Block>

          <Block id="principes" n="4" title="Les 5 principes" goal="Une boucle courte.">
            <Step>Cadrer le besoin, le résultat, les limites.</Step>
            <Step>Demander une tâche précise, ancrée dans le projet.</Step>
            <Step>Générer une proposition.</Step>
            <Step>Vérifier : lire, tester, refuser ce qui est fragile.</Step>
            <Step>Avancer : garder seulement l&apos;étape qui tient.</Step>
          </Block>

          <Block id="limites" n="5" title="Forces et limites" goal="Accélérer sans lâcher le contrôle.">
            <Step>Ça accélère le démarrage, le debug et la documentation.</Step>
            <Step>Ça ne remplace pas le jugement, le métier, ni la sécurité.</Step>
            <Say>Un code plausible peut rester faux. Le résultat porte votre nom.</Say>
          </Block>

          <Block id="role" n="6" title="Rôle de l'IA" goal="Copilote. Vous pilotez.">
            <Step>Cadrage : une idée vague devient des tâches.</Step>
            <Step>Pair : code, alternatives, tests.</Step>
            <Step>Première relecture : oublis et risques visibles.</Step>
          </Block>

          <Block id="outils" n="7" title="Outils" goal="Un outil par moment. Cursor ouvert avant l'exemple.">
            <Step>Besoin flou : Claude, pour la spec et le plan.</Step>
            <Step>Code dans le projet : Cursor.</Step>
            <Step>Première brique ou tests : Codex.</Step>
            <Step>Compte gratuit suffit. Débloquer ceux qui sont coincés ici.</Step>
          </Block>

          <Block id="exemple" n="8" title="Exemple" goal="Un cas du groupe, pas un exercice commun.">
            <Step>Contexte : pour qui, et quelle situation.</Step>
            <Step>Demande : une tâche, un fichier, un critère de réussite.</Step>
            <Step>Montrer la boucle une fois : demander, lire, corriger, avancer.</Step>
            <Say>Éviter « fais mon app » et l&apos;acceptation sans lecture.</Say>
          </Block>

          <Block id="pas" n="9" title="Premier pas" goal="Chacun a lancé sa boucle.">
            <Step>Une phrase : pour qui c&apos;est.</Step>
            <Step>Une phrase : ce qui doit exister samedi.</Step>
            <Step>Une forme : écran, texte, voix ou API.</Step>
            <Step>Lancer le premier cadrage dans Cursor avant de quitter.</Step>
            <Say>Dire quoi finir avant demain 19h30.</Say>
          </Block>

          <Block id="suite" n="10" title="La suite des matières" goal="Demain on construit. Samedi on montre.">
            <Step>28 nov · Prompt : contexte, format de sortie, itération courte.</Step>
            <Step>28 nov · Idée vers spec : utilisateur, parcours, critère de fini.</Step>
            <Step>28 nov · Build et debug : une brique, un symptôme, une correction prouvée.</Step>
            <Step>29 nov · Démo du parcours, même incomplet, et la prochaine étape.</Step>
          </Block>
        </ol>

        <p className="mt-6 text-center text-xs text-[color:var(--hk-muted,var(--fd-muted))]">
          <Link href="/hackathon/slides/vibe-coding-masterclass" className="font-semibold underline">
            Slides de la masterclass
          </Link>
        </p>
      </main>
    </div>
  );
}

function Block({
  id,
  n,
  title,
  goal,
  children,
}: {
  id: string;
  n: string;
  title: string;
  goal: string;
  children: ReactNode;
}) {
  return (
    <li
      id={id}
      className="scroll-mt-28 list-none rounded-2xl border border-[color:var(--hk-border,var(--fd-border))] bg-[color:var(--hk-surface,var(--fd-card))] p-4"
    >
      <div className="flex items-baseline gap-2">
        <span className="text-sm font-black tabular-nums text-[color:var(--hk-accent,var(--fd-primary))]">
          {n}
        </span>
        <h2 className="text-base font-black text-[color:var(--hk-text,var(--fd-text))]">{title}</h2>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[color:var(--hk-muted,var(--fd-muted))]">{goal}</p>
      <div className="mt-3 space-y-2">{children}</div>
    </li>
  );
}

function Step({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 text-sm leading-snug text-[color:var(--hk-text,var(--fd-text))]">
      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[color:var(--hk-accent,var(--fd-primary))]" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function Say({ children }: { children: ReactNode }) {
  return (
    <p className="border-l-2 border-[color:var(--hk-accent,var(--fd-primary))] pl-3 text-sm font-semibold leading-snug text-[color:var(--hk-text,var(--fd-text))]">
      {children}
    </p>
  );
}
