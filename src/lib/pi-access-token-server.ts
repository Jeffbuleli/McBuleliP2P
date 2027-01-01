type PiMe = {
  uid?: string;
  username?: string;
  wallet_address?: string;
  credentials?: { scopes?: unknown };
};

export type PiMeUser = {
  uid: string;
  username: string;
  walletAddress: string | null;
  /** Granted scopes from `GET /v2/me` (`credentials.scopes`). Empty if Pi omitted them. */
  scopes: string[];
};

function scopesFromMe(me: PiMe): string[] {
  const raw = me.credentials?.scopes;
  if (!Array.isArray(raw)) return [];
  return raw.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
}

/**
 * A2U needs the user to consent to `wallet_address` the same way as `username`:
 * `Pi.authenticate([...scopes])` opens Pi Browser's consent modal.
 * Official `UserDTO` stores that consent in `credentials.scopes`, not as a `G…` field.
 * If Pi omits the scopes list, do not invent a block.
 */
export function piWalletScopeGranted(me: {
  scopes: string[];
  walletAddress: string | null;
}): boolean {
  if (me.walletAddress) return true;
  if (me.scopes.length === 0) return true;
  return me.scopes.includes("wallet_address");
}

/** Verify Pi SDK access token (same as /api/auth/pi/link). */
export async function piMeFromAccessToken(
  accessToken: string,
): Promise<PiMeUser | null> {
  const token = accessToken.trim();
  if (!token) return null;

  const meRes = await fetch("https://api.minepi.com/v2/me", {
    method: "GET",
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  }).catch(() => null);

  if (!meRes?.ok) return null;

  const me = (await meRes.json().catch(() => ({}))) as PiMe;
  const username = me.username?.trim() ?? "";
  const uid = me.uid?.trim() ?? "";
  if (!username || !uid) return null;
  const wallet = me.wallet_address?.trim() ?? "";
  return {
    uid,
    username,
    walletAddress: wallet.startsWith("G") ? wallet : null,
    scopes: scopesFromMe(me),
  };
}