import { cookies } from "next/headers";
import { citizenCookieOptions } from "@/lib/citizen/token";

export const ACCOUNT_COOKIE = "ngemba_account";

export async function readAccountToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(ACCOUNT_COOKIE)?.value ?? null;
}

export function accountCookieOptions(secure: boolean) {
  return citizenCookieOptions(secure);
}
