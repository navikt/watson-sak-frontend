import { describe, expect, it } from "vitest";
import { saksalder } from "./saksalder";

const nå = new Date("2026-06-30T12:00:00Z");

describe("saksalder", () => {
  it.each([
    ["2026-06-30T08:00:00Z", "0-7d"],
    ["2026-06-23T12:00:00Z", "0-7d"],
    ["2026-06-22T12:00:00Z", "8-30d"],
    ["2026-05-31T12:00:00Z", "8-30d"],
    ["2026-05-30T12:00:00Z", "31-90d"],
    ["2026-01-01T12:00:00Z", "91-365d"],
    ["2025-06-29T12:00:00Z", "365d+"],
  ])("gir riktig intervall for %s", (opprettet, forventet) => {
    expect(saksalder(opprettet, nå)).toBe(forventet);
  });

  it("gir ukjent når datoen mangler, er ugyldig eller ligger frem i tid", () => {
    expect(saksalder(null, nå)).toBe("ukjent");
    expect(saksalder(undefined, nå)).toBe("ukjent");
    expect(saksalder("ikke en dato", nå)).toBe("ukjent");
    expect(saksalder("2026-07-05T12:00:00Z", nå)).toBe("ukjent");
  });
});
