import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionSecret, verifySessionToken } from "@/lib/auth";

/** Protège /admin : sans session valide, renvoie vers /admin/login. */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/admin/login")) return NextResponse.next();

  let ok = false;
  try {
    ok = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value, sessionSecret(), new Date());
  } catch {
    ok = false; // secret absent ou invalide : on refuse
  }
  if (ok) return NextResponse.next();
  return NextResponse.redirect(new URL("/admin/login", request.url));
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
