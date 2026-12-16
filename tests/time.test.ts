import { expect, test } from "vitest";
import { weekStart } from "@/lib/time";

test("mercredi → lundi de la semaine", () => {
  expect(weekStart(new Date("2026-12-16T12:00:00Z"))).toBe("2026-12-14");
});

test("lundi lui-même", () => {
  expect(weekStart(new Date("2026-12-14T08:00:00Z"))).toBe("2026-12-14");
});

test("dimanche 29/03/2026 23 h 30 à Paris (passage à l'heure d'été)", () => {
  expect(weekStart(new Date("2026-03-29T21:30:00Z"))).toBe("2026-03-23");
});

test("lundi 30/03/2026 00 h 30 à Paris", () => {
  expect(weekStart(new Date("2026-03-29T22:30:00Z"))).toBe("2026-03-30");
});

test("dimanche 25/10/2026 23 h 30 à Paris (retour à l'heure d'hiver)", () => {
  expect(weekStart(new Date("2026-10-25T22:30:00Z"))).toBe("2026-10-19");
});

test("lundi 00 h 30 à Paris en hiver (encore dimanche en UTC)", () => {
  expect(weekStart(new Date("2026-12-13T23:30:00Z"))).toBe("2026-12-14");
});

test("semaine à cheval sur deux années", () => {
  expect(weekStart(new Date("2027-01-01T12:00:00Z"))).toBe("2026-12-28");
});
