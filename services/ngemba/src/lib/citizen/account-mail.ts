import { NGEMBA_EMAIL_FROM } from "@/lib/email/brand";
import { readEnvKey } from "@/lib/env";

function appUrl(): string {
  return (
    readEnvKey("APP_URL") ||
    readEnvKey("NEXT_PUBLIC_APP_URL") ||
    "https://ngemba-rdc.org"
  ).replace(/\/$/, "");
}

async function send(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<boolean> {
  const apiKey = readEnvKey("RESEND_API_KEY");
  if (!apiKey) {
    console.warn("[ngemba] citizen email skipped - missing RESEND_API_KEY");
    return false;
  }
  const from = readEnvKey("NGEMBA_OPS_EMAIL_FROM") || NGEMBA_EMAIL_FROM;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      text: input.text,
    }),
  });
  if (!res.ok) {
    console.error("[ngemba] citizen email failed", res.status);
    return false;
  }
  console.info("[ngemba] citizen email sent", {
    kind: input.subject.startsWith("Confirmez") ? "confirm" : "reset",
  });
  return true;
}

export function sendSignupConfirmation(email: string, token: string) {
  const link = `${appUrl()}/compte/confirmer?token=${encodeURIComponent(token)}`;
  return send({
    to: email,
    subject: "Confirmez votre compte Ngemba",
    text:
      "Bienvenue sur Ngemba.\n\n" +
      "Confirmez cette adresse pour pouvoir retrouver votre mot de passe plus tard :\n" +
      `${link}\n\n` +
      "Le lien expire dans 24 heures. Si vous n'avez pas créé de compte, ignorez ce message.",
  });
}

export function sendPasswordReset(email: string, token: string) {
  const link = `${appUrl()}/compte/reinitialiser?token=${encodeURIComponent(token)}`;
  return send({
    to: email,
    subject: "Nouveau mot de passe Ngemba",
    text:
      "Vous avez demandé un nouveau mot de passe Ngemba.\n\n" +
      `${link}\n\n` +
      "Le lien expire dans 30 minutes. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
  });
}
