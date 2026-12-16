/**
 * Authentification de l'admin : mot de passe unique, session signée (HMAC-SHA256)
 * dans un cookie httpOnly. Web Crypto uniquement, utilisable dans proxy.ts.
 */

export const SESSION_COOKIE = "agenda_admin";
export const SESSION_MAX_AGE_S = 7 * 24 * 60 * 60;

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_MAX_AGE_S,
};

const encoder = new TextEncoder();

function base64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Comparaison à temps constant (ne dépend que de la longueur de `a`). */
function safeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ (y[i % (y.length || 1)] ?? 0);
  return diff === 0;
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  return base64url(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

/** Jeton `<expiration en ms>.<HMAC base64url>`. */
export async function createSessionToken(secret: string, now: Date): Promise<string> {
  const exp = String(now.getTime() + SESSION_MAX_AGE_S * 1000);
  return `${exp}.${await sign(secret, exp)}`;
}

export async function verifySessionToken(token: string | undefined, secret: string, now: Date): Promise<boolean> {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  const [exp, sig] = parts;
  const ok = safeEqual(sig, await sign(secret, exp));
  return ok && Number(exp) > now.getTime();
}

export function checkPassword(input: string, expected: string): boolean {
  if (!expected) return false;
  return safeEqual(input, expected);
}

/** `SESSION_SECRET` de l'environnement, 32 caractères minimum. */
export function sessionSecret(env: Record<string, string | undefined> = process.env): string {
  const s = env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET manquant dans .env");
  if (s.length < 32) throw new Error("SESSION_SECRET doit faire au moins 32 caractères");
  return s;
}

const LOGIN_MAX = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

/** Limite les essais de connexion : 5 par IP sur 15 min glissantes, en mémoire. */
export function createLoginLimiter(max = LOGIN_MAX, windowMs = LOGIN_WINDOW_MS) {
  const hits = new Map<string, number[]>();
  return {
    /** Enregistre un essai ; `false` = bloqué. */
    hit(ip: string, now: Date): boolean {
      const t = now.getTime();
      for (const [k, v] of hits) {
        const kept = v.filter((x) => t - x < windowMs);
        if (kept.length) hits.set(k, kept);
        else hits.delete(k);
      }
      const recent = hits.get(ip) ?? [];
      if (recent.length >= max) return false;
      hits.set(ip, [...recent, t]);
      return true;
    },
  };
}

export const loginLimiter = createLoginLimiter();

/**
 * IP du client derrière Nginx Proxy Manager : `X-Real-IP` (posé par le proxy), sinon la
 * dernière entrée de `X-Forwarded-For` (la première est fournie par le client, donc falsifiable).
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const last = headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return last || "local";
}
