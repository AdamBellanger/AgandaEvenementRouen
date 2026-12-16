import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from "./auth";

export async function hasSession(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    return await verifySessionToken(token, sessionSecret(), new Date());
  } catch {
    return false;
  }
}

/** À appeler en tête de chaque server action admin (on ne se fie pas qu'à proxy.ts). */
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) redirect("/admin/login");
}
