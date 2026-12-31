type PiMe = {
  uid?: string;
  username?: string;
};

/** Verify Pi SDK access token (same as /api/auth/pi/link). */
export async function piMeFromAccessToken(
  accessToken: string,
): Promise<{ uid: string; username: string } | null> {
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
  return { uid, username };
}