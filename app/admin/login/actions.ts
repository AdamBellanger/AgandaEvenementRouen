"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  checkPassword,
  clientIp,
  createSessionToken,
  loginLimiter,
  SESSION_COOKIE,
  sessionCookieOptions,
  sessionSecret,
} from "@/lib/auth";

export async function login(formData: FormData): Promise<void> {
  const now = new Date();
  if (!loginLimiter.hit(clientIp(await headers()), now)) redirect("/admin/login?erreur=bloque");

  const password = String(formData.get("password") ?? "");
  if (!checkPassword(password, process.env.ADMIN_PASSWORD ?? "")) redirect("/admin/login?erreur=mdp");

  (await cookies()).set(SESSION_COOKIE, await createSessionToken(sessionSecret(), now), sessionCookieOptions);
  redirect("/admin");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/admin/login");
}
