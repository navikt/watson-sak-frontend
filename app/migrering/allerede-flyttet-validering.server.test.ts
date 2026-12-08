import { describe, expect, it } from "vitest";
import { parseKandidatId, parseSakId } from "./allerede-flyttet-validering.server";

function skjema(felter: Record<string, string>) {
  const data = new FormData();
  for (const [navn, verdi] of Object.entries(felter)) data.set(navn, verdi);
  return data;
}

describe("parseSakId", () => {
  it.each(["1", "100482", " 100482 ", String(Number.MAX_SAFE_INTEGER)])("godtar %s", (verdi) => {
    expect(parseSakId(skjema({ sakId: verdi }))).toBe(verdi.trim());
  });

  it.each(["", "0", "012", "-1", "1.5", "1e3", "abc", "9007199254740993"])(
    "avviser %s",
    (verdi) => {
      expect(parseSakId(skjema({ sakId: verdi }))).toBeNull();
    },
  );

  it("avviser manglende felt", () => {
    expect(parseSakId(skjema({}))).toBeNull();
  });
});

describe("parseKandidatId", () => {
  it("godtar kilde og PID", () => {
    expect(parseKandidatId(skjema({ kandidatId: "UTREDNING:200014" }))).toBe("UTREDNING:200014");
  });

  it.each([
    "UTREDNING",
    "UTREDNING:",
    "utredning:1",
    "UTREDNING:abc",
    "UTREDNING:1234567890123",
    "A:1:2",
  ])("avviser %s", (verdi) => {
    expect(parseKandidatId(skjema({ kandidatId: verdi }))).toBeNull();
  });
});
