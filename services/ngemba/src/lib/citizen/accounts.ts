import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "crypto";
import fs from "fs";
import path from "path";

export type CitizenAccount = {
  email: string;
  firstName: string;
  phone: string;
  passwordHash: string;
  salt: string;
  emailConfirmedAt: string | null;
  confirmTokenHash: string | null;
  confirmExpiresAt: string | null;
  resetTokenHash: string | null;
  resetExpiresAt: string | null;
  sessionTokenHash: string | null;
  createdAt: string;
};

const FILE = path.join(process.cwd(), "data", "citizen-accounts.json");

function load(): CitizenAccount[] {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    const parsed = JSON.parse(raw) as CitizenAccount[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function save(rows: CitizenAccount[]) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(rows, null, 2));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 32).toString("hex");
}

export function passwordsMatch(
  password: string,
  salt: string,
  passwordHash: string,
): boolean {
  const next = Buffer.from(hashPassword(password, salt), "hex");
  const prev = Buffer.from(passwordHash, "hex");
  if (next.length !== prev.length) return false;
  return timingSafeEqual(next, prev);
}

export function findAccount(email: string): CitizenAccount | null {
  const key = normalizeEmail(email);
  return load().find((row) => row.email === key) ?? null;
}

export function issueSignup(input: {
  email: string;
  password: string;
  firstName: string;
  phone: string;
}): { account: CitizenAccount; token: string; created: boolean } | null {
  const email = normalizeEmail(input.email);
  if (!email.includes("@") || input.password.length < 8) return null;
  const rows = load();
  const token = randomBytes(24).toString("hex");
  const now = Date.now();
  const existing = rows.find((row) => row.email === email);
  if (existing?.emailConfirmedAt) return null;
  const salt = existing?.salt ?? randomBytes(16).toString("hex");
  const next: CitizenAccount = {
    email,
    firstName: input.firstName.trim().slice(0, 80),
    phone: input.phone.trim().slice(0, 24),
    salt,
    passwordHash: hashPassword(input.password, salt),
    emailConfirmedAt: null,
    confirmTokenHash: hashToken(token),
    confirmExpiresAt: new Date(now + 1000 * 60 * 60 * 24).toISOString(),
    resetTokenHash: null,
    resetExpiresAt: null,
    sessionTokenHash: existing?.sessionTokenHash ?? null,
    createdAt: existing?.createdAt ?? new Date(now).toISOString(),
  };
  const without = rows.filter((row) => row.email !== email);
  save([...without, next]);
  return { account: next, token, created: !existing };
}

export function confirmAccount(token: string): boolean {
  const hash = hashToken(token);
  const rows = load();
  const row = rows.find((item) => item.confirmTokenHash === hash);
  if (!row || !row.confirmExpiresAt) return false;
  if (Date.parse(row.confirmExpiresAt) < Date.now()) return false;
  row.emailConfirmedAt = new Date().toISOString();
  row.confirmTokenHash = null;
  row.confirmExpiresAt = null;
  save(rows);
  return true;
}

export function startSession(
  email: string,
  password: string,
): { token: string; account: CitizenAccount } | "bad" | "unconfirmed" {
  const rows = load();
  const row = rows.find((item) => item.email === normalizeEmail(email));
  if (!row || !passwordsMatch(password, row.salt, row.passwordHash)) return "bad";
  if (!row.emailConfirmedAt) return "unconfirmed";
  const token = randomBytes(24).toString("hex");
  row.sessionTokenHash = hashToken(token);
  save(rows);
  return { token, account: row };
}

export function accountFromSession(token: string): CitizenAccount | null {
  if (!token) return null;
  const hash = hashToken(token);
  return load().find((row) => row.sessionTokenHash === hash) ?? null;
}

export function endSession(token: string) {
  const hash = hashToken(token);
  const rows = load();
  const row = rows.find((item) => item.sessionTokenHash === hash);
  if (!row) return;
  row.sessionTokenHash = null;
  save(rows);
}

export function updateAccountProfile(
  token: string,
  patch: { firstName?: string; phone?: string },
): CitizenAccount | null {
  const hash = hashToken(token);
  const rows = load();
  const row = rows.find((item) => item.sessionTokenHash === hash);
  if (!row) return null;
  if (patch.firstName != null) row.firstName = patch.firstName.trim().slice(0, 80);
  if (patch.phone != null) row.phone = patch.phone.trim().slice(0, 24);
  save(rows);
  return row;
}

export function issueReset(email: string): { token: string } | null {
  const rows = load();
  const row = rows.find((item) => item.email === normalizeEmail(email));
  if (!row) return null;
  const token = randomBytes(24).toString("hex");
  row.resetTokenHash = hashToken(token);
  row.resetExpiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  save(rows);
  return { token };
}

export function resetPassword(token: string, password: string): boolean {
  if (password.length < 8) return false;
  const hash = hashToken(token);
  const rows = load();
  const row = rows.find((item) => item.resetTokenHash === hash);
  if (!row || !row.resetExpiresAt) return false;
  if (Date.parse(row.resetExpiresAt) < Date.now()) return false;
  const salt = randomBytes(16).toString("hex");
  row.salt = salt;
  row.passwordHash = hashPassword(password, salt);
  row.resetTokenHash = null;
  row.resetExpiresAt = null;
  row.emailConfirmedAt = row.emailConfirmedAt ?? new Date().toISOString();
  save(rows);
  return true;
}
