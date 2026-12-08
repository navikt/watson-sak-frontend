import { describe, expect, it } from "vitest";
import { oppgavefeltSkjema } from "./oppgavefelt";

const gyldig = {
  oppgavetype: "VUR",
  prioritet: "NORMAL",
  frist: "2027-01-01",
  behandlendeEnhet: "4100",
  beskrivelse: "En beskrivelse",
};

describe("oppgavefeltSkjema", () => {
  it("godtar manglende gjelderverdi", () => {
    expect(oppgavefeltSkjema.safeParse(gyldig).success).toBe(true);
  });

  it("beholder valgt gjelderverdi", () => {
    expect(oppgavefeltSkjema.parse({ ...gyldig, gjelderverdi: "ab0356" }).gjelderverdi).toBe(
      "ab0356",
    );
  });

  it("godtar beskrivelse på 2 500 tegn", () => {
    expect(
      oppgavefeltSkjema.safeParse({
        ...gyldig,
        beskrivelse: "a".repeat(2500),
      }).success,
    ).toBe(true);
  });

  it("avviser beskrivelse på 2 501 tegn med riktig feilmelding", () => {
    const resultat = oppgavefeltSkjema.safeParse({
      ...gyldig,
      beskrivelse: "a".repeat(2501),
    });

    expect(resultat.error?.issues).toEqual([
      expect.objectContaining({
        path: ["beskrivelse"],
        message: "Beskrivelsen kan ikke være lengre enn 2500 tegn",
      }),
    ]);
  });
});
