import { describe, expect, test } from "vitest";
import {
  clientIp,
  checkPassword,
  createLoginLimiter,
  createSessionToken,
  sessionSecret,
  verifySessionToken,
} from "@/lib/auth";

const secret = "s".repeat(40);
const now = new Date("2026-12-16T12:00:00.000Z");
const later = (ms: number) => new Date(now.getTime() + ms);
const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;

describe("jeton de session", () => {
  test("un jeton créé se vérifie", async () => {
    const token = await createSessionToken(secret, now);
    expect(await verifySessionToken(token, secret, later(DAY))).toBe(true);
  });

  test("modifié d'un caractère → false", async () => {
    const token = await createSessionToken(secret, now);
    const last = token.at(-1) === "A" ? "B" : "A";
    expect(await verifySessionToken(token.slice(0, -1) + last, secret, now)).toBe(false);
    const [exp, sig] = token.split(".");
    expect(await verifySessionToken(`${Number(exp) + 1}.${sig}`, secret, now)).toBe(false);
  });

  test("expiré (now + 8 jours) → false", async () => {
    const token = await createSessionToken(secret, now);
    expect(await verifySessionToken(token, secret, later(8 * DAY))).toBe(false);
  });

  test("autre secret → false", async () => {
    const token = await createSessionToken(secret, now);
    expect(await verifySessionToken(token, "t".repeat(40), now)).toBe(false);
  });

  test("undefined ou malformé → false", async () => {
    expect(await verifySessionToken(undefined, secret, now)).toBe(false);
    expect(await verifySessionToken("", secret, now)).toBe(false);
    expect(await verifySessionToken("abc", secret, now)).toBe(false);
    expect(await verifySessionToken("1.2.3", secret, now)).toBe(false);
  });
});

describe("checkPassword", () => {
  test("vrai et faux", () => {
    expect(checkPassword("correct horse", "correct horse")).toBe(true);
    expect(checkPassword("correct hors", "correct horse")).toBe(false);
    expect(checkPassword("correct horsf", "correct horse")).toBe(false);
    expect(checkPassword("", "correct horse")).toBe(false);
  });

  test("mot de passe attendu vide → toujours faux", () => {
    expect(checkPassword("", "")).toBe(false);
  });
});

describe("sessionSecret", () => {
  test("refuse un secret absent ou trop court", () => {
    expect(() => sessionSecret({})).toThrow(/SESSION_SECRET/);
    expect(() => sessionSecret({ SESSION_SECRET: "court" })).toThrow(/32/);
    expect(sessionSecret({ SESSION_SECRET: secret })).toBe(secret);
  });
});

describe("loginLimiter", () => {
  test("5 essais passent, le 6e est bloqué, à nouveau permis 15 min plus tard", () => {
    const limiter = createLoginLimiter();
    for (let i = 0; i < 5; i++) expect(limiter.hit("1.2.3.4", later(i * MIN))).toBe(true);
    expect(limiter.hit("1.2.3.4", later(5 * MIN))).toBe(false);
    expect(limiter.hit("1.2.3.4", later(15 * MIN + 1))).toBe(true);
  });

  test("une autre IP n'est pas bloquée", () => {
    const limiter = createLoginLimiter();
    for (let i = 0; i < 6; i++) limiter.hit("1.2.3.4", now);
    expect(limiter.hit("5.6.7.8", now)).toBe(true);
  });
});

describe("clientIp", () => {
  const h = (o: Record<string, string>) => new Headers(o);
  test("X-Real-IP (posé par le proxy) d'abord", () => {
    expect(clientIp(h({ "x-real-ip": "10.0.0.1", "x-forwarded-for": "1.1.1.1, 10.0.0.1" }))).toBe("10.0.0.1");
  });
  test("sinon la dernière entrée de X-Forwarded-For, pas la première (falsifiable)", () => {
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 10.0.0.2" }))).toBe("10.0.0.2");
  });
  test("rien → local", () => {
    expect(clientIp(h({}))).toBe("local");
  });
});
