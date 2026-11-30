"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useCitizenLocale } from "@/hooks/use-citizen-locale";
import { readCitizenProfile, writeCitizenProfile } from "@/lib/citizen/profile";
import { localeLabels, locales, type Locale } from "@/lib/i18n";
import {
  readLocalTrustedContacts,
  writeLocalTrustedContacts,
} from "@/lib/trusted-contacts/client-store";
import type { TrustedContact } from "@/lib/trusted-contacts/types";
import { citizenPagePad, useDeviceClass } from "@/lib/ui/device";

const emptyContact = (): TrustedContact => ({
  name: "",
  phone: "",
  relation: "",
});

export function AccountView({ initialLocale }: { initialLocale?: string }) {
  const { locale, setLocale, href } = useCitizenLocale(initialLocale);
  const device = useDeviceClass();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [phone, setPhone] = useState("");
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const local = readCitizenProfile();
    setContacts(readLocalTrustedContacts());
    void fetch("/api/citizen/session", { credentials: "include" })
      .then((r) => r.json())
      .then((data: { ok?: boolean; email?: string; firstName?: string; phone?: string }) => {
        if (!data.ok || !data.email) return;
        setSignedIn(true);
        setEmail(data.email);
        setFirstName(data.firstName || local.firstName);
        setPhone(data.phone || local.phone);
        writeCitizenProfile({
          ...local,
          firstName: data.firstName || local.firstName,
          phone: data.phone || local.phone,
          recoveryEmail: data.email,
        });
      })
      .catch(() => undefined);
  }, []);

  async function submitAuth() {
    setBusy(true);
    setNotice(null);
    const path = mode === "signup" ? "/api/citizen/signup" : "/api/citizen/login";
    const res = await fetch(path, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, firstName: "", phone: "" }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
      firstName?: string;
      phone?: string;
    };
    setBusy(false);
    setPassword("");
    if (mode === "signup") {
      setNotice(
        data.message ||
          (res.ok
            ? "Email de confirmation envoyé."
            : "L'email de confirmation n'a pas pu partir."),
      );
      return;
    }
    if (data.error === "unconfirmed") {
      setNotice("Ouvrez l'email de confirmation avant de vous connecter.");
      return;
    }
    if (!res.ok) {
      setNotice("Email ou mot de passe incorrect.");
      return;
    }
    setSignedIn(true);
    setFirstName(data.firstName || "");
    setPhone(data.phone || "");
    writeCitizenProfile({
      ...readCitizenProfile(),
      firstName: data.firstName || "",
      phone: data.phone || "",
      recoveryEmail: email,
    });
    setNotice(null);
  }

  async function forgot() {
    if (!email.includes("@")) {
      setNotice("Indiquez votre email.");
      return;
    }
    const res = await fetch("/api/citizen/forgot", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json().catch(() => ({}))) as { message?: string };
    setNotice(data.message || "Si le compte existe, un email vient de partir.");
  }

  async function saveProfile() {
    writeCitizenProfile({
      ...readCitizenProfile(),
      firstName,
      phone,
      recoveryEmail: email,
    });
    const res = await fetch("/api/citizen/session", {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ firstName, phone }),
    });
    setNotice(res.ok ? "Enregistré." : "Enregistrement impossible.");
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

  async function logout() {
    await fetch("/api/citizen/session", { method: "DELETE", credentials: "include" });
    setSignedIn(false);
    setPassword("");
    setNotice(null);
  }

  const shell = `ng-shell mx-auto min-h-dvh ${citizenPagePad(device)} ${
    device === "desktop" ? "max-w-md" : "max-w-sm"
  }`;

  if (!signedIn) {
    return (
      <main className={`${shell} flex flex-col justify-center`}>
        <Link href={href("/")} className="mb-8 text-sm font-semibold text-ng-primary">
          ← Accueil
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-ng-text">
          {mode === "login" ? "Connexion" : "Créer un compte"}
        </h1>
        <form
          className="mt-6 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submitAuth();
          }}
        >
          <label className="text-sm font-medium text-ng-text">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="vous@email.com"
              className="mt-1 min-h-12 w-full rounded-2xl border border-[var(--ng-border)] bg-white px-3 text-sm"
            />
          </label>
          <div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-ng-text">Mot de passe</span>
              {mode === "login" ? (
                <button
                  type="button"
                  onClick={() => void forgot()}
                  className="text-xs font-semibold text-ng-primary"
                >
                  Oublié ?
                </button>
              ) : null}
            </div>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              className="mt-1 min-h-12 w-full rounded-2xl border border-[var(--ng-border)] bg-white px-3 text-sm"
            />
          </div>
          {notice ? <p className="text-sm text-ng-primary">{notice}</p> : null}
          <button
            type="submit"
            disabled={busy}
            className="min-h-[52px] rounded-2xl bg-ng-primary text-sm font-semibold text-white disabled:opacity-60"
          >
            {mode === "login" ? "Se connecter" : "Créer le compte"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-ng-muted">
          {mode === "login" ? "Pas encore de compte ?" : "Déjà un compte ?"}{" "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "signup" : "login");
              setNotice(null);
            }}
            className="font-semibold text-ng-primary"
          >
            {mode === "login" ? "Créer un compte" : "Se connecter"}
          </button>
        </p>
      </main>
    );
  }

  return (
    <main className={`${shell} space-y-4`}>
      <div className="flex items-center justify-between">
        <Link href={href("/")} className="text-sm font-semibold text-ng-primary">
          ← Accueil
        </Link>
        <button type="button" onClick={() => void logout()} className="text-xs font-semibold text-ng-muted">
          Sortir
        </button>
      </div>
      <h1 className="text-xl font-semibold text-ng-text">
        {firstName || "Mon compte"}
      </h1>
      <p className="text-sm text-ng-muted">{email}</p>

      <section className="space-y-3 rounded-2xl border border-[var(--ng-border)] bg-white p-4">
        <label className="block text-sm font-medium text-ng-text">
          Prénom
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="mt-1 min-h-11 w-full rounded-2xl border border-[var(--ng-border)] px-3 text-sm"
          />
        </label>
        <label className="block text-sm font-medium text-ng-text">
          Téléphone
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            className="mt-1 min-h-11 w-full rounded-2xl border border-[var(--ng-border)] px-3 text-sm"
          />
        </label>
        <button
          type="button"
          onClick={() => void saveProfile()}
          className="min-h-11 rounded-2xl bg-ng-primary px-4 text-sm font-semibold text-white"
        >
          Enregistrer
        </button>
      </section>

      <section className="space-y-3 rounded-2xl border border-[var(--ng-border)] bg-white p-4">
        <h2 className="text-sm font-semibold text-ng-text">Personnes à appeler</h2>
        {contacts.concat(contacts.length < 3 ? [emptyContact()] : []).map((c, i) => (
          <div key={i} className="grid gap-2">
            <input
              value={c.name}
              placeholder="Nom"
              onChange={(e) => {
                const next = [...contacts];
                next[i] = { ...c, name: e.target.value };
                setContacts(next);
              }}
              className="min-h-11 rounded-2xl border border-[var(--ng-border)] px-3 text-sm"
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
              className="min-h-11 rounded-2xl border border-[var(--ng-border)] px-3 text-sm"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={() => saveContacts(contacts)}
          className="min-h-11 rounded-2xl border border-[var(--ng-border)] px-4 text-sm font-semibold text-ng-primary"
        >
          Enregistrer
        </button>
      </section>

      <section className="rounded-2xl border border-[var(--ng-border)] bg-white p-4">
        <label className="text-sm font-medium text-ng-text">
          Langue
          <select
            value={locale}
            onChange={(e) => setLocale(e.target.value as Locale)}
            className="mt-1 min-h-11 w-full rounded-2xl border border-[var(--ng-border)] px-3 text-sm"
          >
            {locales.map((code) => (
              <option key={code} value={code}>
                {localeLabels[code]}
              </option>
            ))}
          </select>
        </label>
        <Link href={href("/me")} className="mt-3 inline-block text-sm font-semibold text-ng-primary">
          Mes alertes
        </Link>
      </section>
      {notice ? <p className="text-sm text-ng-primary">{notice}</p> : null}
    </main>
  );
}
