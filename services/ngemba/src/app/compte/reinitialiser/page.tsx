"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function ResetInner() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  async function submit() {
    const res = await fetch("/api/citizen/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    setNotice(
      res.ok
        ? "Mot de passe mis à jour."
        : "Lien invalide, expiré, ou mot de passe trop court (8 caractères).",
    );
  }

  return (
    <main className="ng-shell mx-auto max-w-md space-y-3 px-4 py-10">
      <h1 className="text-xl font-semibold text-ng-text">Nouveau mot de passe</h1>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password"
        className="min-h-11 w-full rounded-xl border border-[var(--ng-border)] px-3 text-sm"
        placeholder="8 caractères minimum"
      />
      <button
        type="button"
        onClick={() => void submit()}
        className="min-h-11 rounded-xl bg-ng-primary px-4 text-sm font-semibold text-white"
      >
        Enregistrer
      </button>
      {notice ? <p className="text-sm text-ng-primary">{notice}</p> : null}
      <Link href="/compte" className="block text-sm font-semibold text-ng-primary">
        Retour au compte
      </Link>
    </main>
  );
}

export default function ResetPage() {
  return (
    <Suspense fallback={null}>
      <ResetInner />
    </Suspense>
  );
}
