"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCitizenLocale } from "@/hooks/use-citizen-locale";
import {
  hashSecurityCode,
  readCitizenProfile,
  writeCitizenProfile,
  type CitizenProfile,
} from "@/lib/citizen/profile";
import { localeLabels, locales, type Locale } from "@/lib/i18n";
import {
  readLocalTrustedContacts,
  writeLocalTrustedContacts,
} from "@/lib/trusted-contacts/client-store";
import type { TrustedContact } from "@/lib/trusted-contacts/types";
import { citizenPagePad, citizenShellMaxWidth, useDeviceClass } from "@/lib/ui/device";

const emptyContact = (): TrustedContact => ({
  name: "",
  phone: "",
  relation: "",
});

export function AccountView({ initialLocale }: { initialLocale?: string }) {
  const { locale, setLocale, href } = useCitizenLocale(initialLocale);
  const device = useDeviceClass();
  const [profile, setProfile] = useState<CitizenProfile | null>(null);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const saved = readCitizenProfile();
    setProfile(saved);
    setContacts(readLocalTrustedContacts());
    setUnlocked(!saved.pinHash);
  }, []);

  if (!profile) return null;
  const locked = Boolean(profile.pinHash) && !unlocked;

  async function saveProfile(next: CitizenProfile) {
    writeCitizenProfile(next);
    setProfile(next);
    setNotice("Enregistré sur ce téléphone.");
  }

  async function saveCode() {
    if (!/^\d{4,6}$/.test(code)) {
      setNotice("Le code fait 4 à 6 chiffres.");
      return;
    }
    const pinHash = await hashSecurityCode(code);
    await saveProfile({ ...profile!, pinHash });
    setCode("");
    setUnlocked(true);
  }

  async function unlock() {
    if (!profile?.pinHash) return;
    const pinHash = await hashSecurityCode(code);
    if (pinHash !== profile.pinHash) {
      setNotice("Code incorrect.");
      return;
    }
    setUnlocked(true);
    setCode("");
    setNotice(null);
  }

  async function signup() {
    if (!profile?.recoveryEmail.includes("@")) {
      setNotice("Indiquez un email pour recevoir la confirmation.");
      return;
    }
    if (password.length < 8) {
      setNotice("Le mot de passe fait au moins 8 caractères.");
      return;
    }
    writeCitizenProfile(profile);
    const res = await fetch("/api/citizen/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: profile.recoveryEmail,
        password,
        firstName: profile.firstName,
        phone: profile.phone,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setPassword("");
    setNotice(
      data.message ||
        (res.ok
          ? "Email de confirmation envoyé."
          : "L'email de confirmation n'a pas pu partir. Réessayez."),
    );
  }

  async function forgot() {
    if (!profile?.recoveryEmail.includes("@")) {
      setNotice("Indiquez l'email du compte.");
      return;
    }
    const res = await fetch("/api/citizen/forgot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: profile.recoveryEmail }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setNotice(data.message || "Demande envoyée.");
  }

  function saveContacts(next: TrustedContact[]) {
    const clean = next
      .map((c) => ({
        name: c.name.trim(),
        phone: c.phone?.trim() || null,
        relation: c.relation?.trim() || null,
      }))
      .filter((c) => c.name)
      .slice(0, 3);
    writeLocalTrustedContacts(clean);
    setContacts(clean);
    setNotice("Personnes de référence enregistrées.");
  }

  return (
    <main
      className={`ng-shell mx-auto min-h-dvh space-y-4 ${citizenPagePad(device)} ${citizenShellMaxWidth(device)}`}
    >
      <Link href={href("/")} className="text-sm font-semibold text-ng-primary">
        ← Accueil
      </Link>
      <header>
        <h1 className="text-xl font-semibold text-ng-text">Mon compte</h1>
        <p className="mt-1 text-sm text-ng-muted">
          Ces informations restent sur ce téléphone. Elles partent avec une
          alerte pour que l’équipe sache qui appeler.
        </p>
      </header>

      <section className="space-y-3 rounded-2xl border border-[var(--ng-border)] bg-ng-surface p-4">
        <h2 className="text-sm font-semibold text-ng-primary">Vous</h2>
        <label className="block text-xs font-semibold text-ng-muted">
          Prénom
          <input
            value={profile.firstName}
            onChange={(e) => setProfile({ ...profile, firstName: e.target.value })}
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm text-ng-text"
            autoComplete="given-name"
          />
        </label>
        <label className="block text-xs font-semibold text-ng-muted">
          Téléphone pour vous joindre
          <input
            value={profile.phone}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm text-ng-text"
            inputMode="tel"
            autoComplete="tel"
          />
        </label>
        <label className="block text-xs font-semibold text-ng-muted">
          Email de récupération
          <input
            value={profile.recoveryEmail}
            onChange={(e) =>
              setProfile({ ...profile, recoveryEmail: e.target.value })
            }
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm text-ng-text"
            inputMode="email"
            autoComplete="email"
          />
        </label>
        <label className="block text-xs font-semibold text-ng-muted">
          Mot de passe du compte
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm text-ng-text"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void saveProfile(profile)}
            className="min-h-11 rounded-xl border border-[var(--ng-border)] px-4 text-sm font-semibold text-ng-primary"
          >
            Enregistrer sur ce téléphone
          </button>
          <button
            type="button"
            onClick={() => void signup()}
            className="min-h-11 rounded-xl bg-ng-primary px-4 text-sm font-semibold text-white"
          >
            Créer le compte
          </button>
          <button
            type="button"
            onClick={() => void forgot()}
            className="min-h-11 rounded-xl px-4 text-sm font-semibold text-ng-muted"
          >
            Mot de passe oublié
          </button>
        </div>
        <p className="text-xs leading-relaxed text-ng-muted">
          Créer le compte envoie toujours un email de confirmation. Ce lien
          sert aussi à retrouver le mot de passe.
        </p>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--ng-border)] bg-ng-surface p-4">
        <h2 className="text-sm font-semibold text-ng-primary">Code de sécurité</h2>
        <p className="text-xs leading-relaxed text-ng-muted">
          Comme un verrou local : il faut le code pour modifier les personnes
          de référence. Il n’est pas envoyé à Ngemba.
        </p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          placeholder={profile.pinHash ? "Code" : "Choisir 4 à 6 chiffres"}
          className="min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm text-ng-text"
        />
        <button
          type="button"
          onClick={() => void (locked ? unlock() : saveCode())}
          className="min-h-11 rounded-xl border border-[var(--ng-border)] px-4 text-sm font-semibold text-ng-primary"
        >
          {locked ? "Déverrouiller" : "Enregistrer le code"}
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--ng-border)] bg-ng-surface p-4">
        <h2 className="text-sm font-semibold text-ng-primary">
          Personnes de référence
        </h2>
        <p className="text-xs leading-relaxed text-ng-muted">
          À appeler si vous n’êtes plus joignable. Trois personnes au plus.
        </p>
        {locked ? (
          <p className="text-sm text-ng-muted">Entrez le code pour modifier.</p>
        ) : (
          <>
            {contacts.concat(contacts.length < 3 ? [emptyContact()] : []).map((c, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-3">
                <input
                  value={c.name}
                  placeholder="Nom"
                  onChange={(e) => {
                    const next = [...contacts];
                    next[i] = { ...c, name: e.target.value };
                    setContacts(next);
                  }}
                  className="min-h-11 rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm"
                />
                <input
                  value={c.phone ?? ""}
                  placeholder="Téléphone"
                  inputMode="tel"
                  onChange={(e) => {
                    const next = [...contacts];
                    next[i] = { ...c, phone: e.target.value };
                    setContacts(next);
                  }}
                  className="min-h-11 rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm"
                />
                <input
                  value={c.relation ?? ""}
                  placeholder="Lien (mère, ami…)"
                  onChange={(e) => {
                    const next = [...contacts];
                    next[i] = { ...c, relation: e.target.value };
                    setContacts(next);
                  }}
                  className="min-h-11 rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={() => saveContacts(contacts)}
              className="min-h-11 rounded-xl bg-ng-primary px-4 text-sm font-semibold text-white"
            >
              Enregistrer les personnes
            </button>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--ng-border)] bg-ng-surface p-4">
        <h2 className="text-sm font-semibold text-ng-primary">Langue</h2>
        <select
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          className="mt-2 min-h-11 w-full rounded-xl border border-[var(--ng-border)] bg-ng-bg px-3 text-sm"
        >
          {locales.map((code) => (
            <option key={code} value={code}>
              {localeLabels[code]}
            </option>
          ))}
        </select>
        <Link href={href("/me")} className="mt-3 inline-block text-sm font-semibold text-ng-primary">
          Mes alertes
        </Link>
      </section>

      {notice ? <p className="text-sm text-ng-primary">{notice}</p> : null}
    </main>
  );
}
