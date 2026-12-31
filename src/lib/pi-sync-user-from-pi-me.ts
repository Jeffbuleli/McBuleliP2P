import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";

export type SyncPiUserResult =
  | { ok: true }
  | { ok: false; code: "pi_uid_already_linked" };

/** Attach Pi uid/username to the McBuleli session user (from SDK accessToken). */
export async function syncPiUidToSessionUser(
  userId: string,
  pi: { uid: string; username: string },
): Promise<SyncPiUserResult> {
  const db = getDb();
  const [dup] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.piUid, pi.uid))
    .limit(1);
  if (dup && dup.id !== userId) {
    return { ok: false, code: "pi_uid_already_linked" };
  }
  await db
    .update(users)
    .set({ piUid: pi.uid, piUsername: pi.username })
    .where(eq(users.id, userId));
  return { ok: true };
}