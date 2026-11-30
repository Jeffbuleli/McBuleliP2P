/** Profil citoyen sur ce téléphone. Le code n'est jamais envoyé au serveur. */

export type CitizenProfile = {
  firstName: string;
  phone: string;
  recoveryEmail: string;
  /** Empreinte du code. Jamais le code en clair. */
  pinHash: string | null;
};

const KEY = "ngemba_citizen_profile_v1";

export const EMPTY_PROFILE: CitizenProfile = {
  firstName: "",
  phone: "",
  recoveryEmail: "",
  pinHash: null,
};

export function readCitizenProfile(): CitizenProfile {
  if (typeof window === "undefined") return EMPTY_PROFILE;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return EMPTY_PROFILE;
    const parsed = JSON.parse(raw) as Partial<CitizenProfile>;
    return {
      firstName: String(parsed.firstName ?? "").slice(0, 80),
      phone: String(parsed.phone ?? "").slice(0, 24),
      recoveryEmail: String(parsed.recoveryEmail ?? "").slice(0, 120),
      pinHash: typeof parsed.pinHash === "string" ? parsed.pinHash : null,
    };
  } catch {
    return EMPTY_PROFILE;
  }
}

export function writeCitizenProfile(profile: CitizenProfile): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    KEY,
    JSON.stringify({
      firstName: profile.firstName.trim().slice(0, 80),
      phone: profile.phone.trim().slice(0, 24),
      recoveryEmail: profile.recoveryEmail.trim().slice(0, 120),
      pinHash: profile.pinHash,
    }),
  );
}

export async function hashSecurityCode(code: string): Promise<string> {
  const data = new TextEncoder().encode(`ngemba-security:${code}`);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export type ExtremeKind = "agression" | "sante" | "incendie" | "enfant" | "autre";

export const EXTREME_KINDS: Array<{ id: ExtremeKind; label: string }> = [
  { id: "agression", label: "Agression" },
  { id: "sante", label: "Santé" },
  { id: "incendie", label: "Incendie" },
  { id: "enfant", label: "Enfant" },
  { id: "autre", label: "Autre danger" },
];

export function extremeKindLabel(kind: string | null | undefined): string | null {
  return EXTREME_KINDS.find((item) => item.id === kind)?.label ?? null;
}

/** Envoyé avec l'alerte. Pas de code. */
export function reporterFromProfile(): {
  firstName: string;
  phone: string | null;
  recoveryEmail: string | null;
} | null {
  const profile = readCitizenProfile();
  if (!profile.firstName && !profile.phone && !profile.recoveryEmail) return null;
  return {
    firstName: profile.firstName,
    phone: profile.phone || null,
    recoveryEmail: profile.recoveryEmail || null,
  };
}
