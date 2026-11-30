"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";

function ConfirmInner() {
  const token = useSearchParams().get("token") ?? "";
  const [state, setState] = useState<"wait" | "ok" | "bad">("wait");

  useEffect(() => {
    if (token.length < 20) {
      setState("bad");
      return;
    }
    void fetch("/api/citizen/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).then((res) => setState(res.ok ? "ok" : "bad"));
  }, [token]);

  return (
    <main className="ng-shell mx-auto max-w-md px-4 py-10">
      <h1 className="text-xl font-semibold text-ng-text">Confirmation</h1>
      <p className="mt-3 text-sm text-ng-muted">
        {state === "wait"
          ? "Vérification du lien…"
          : state === "ok"
            ? "Adresse confirmée. Vous pourrez demander un nouveau mot de passe avec cet email."
            : "Lien invalide ou expiré. Recréez le compte depuis Compte pour recevoir un nouvel email."}
      </p>
      <Link href="/compte" className="mt-4 inline-block text-sm font-semibold text-ng-primary">
        Retour au compte
      </Link>
    </main>
  );
}

export default function ConfirmPage() {
  return (
    <Suspense fallback={null}>
      <ConfirmInner />
    </Suspense>
  );
}
