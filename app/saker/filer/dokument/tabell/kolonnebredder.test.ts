import { describe, expect, it } from "vitest";
import { MINSTE_KOLONNEBREDDE, flyttSkillelinje, prosentbredder } from "./kolonnebredder";

describe("prosentbredder", () => {
  it("deler likt når tabellen ikke har kolonnebredder", () => {
    expect(prosentbredder(undefined, 2)).toEqual([50, 50]);
  });

  it("normaliserer vekter til prosent", () => {
    expect(prosentbredder([100, 300], 2)).toEqual([25, 75]);
  });

  it("deler likt når antallet ikke stemmer med kolonnene", () => {
    expect(prosentbredder([20, 80], 3)).toEqual([100 / 3, 100 / 3, 100 / 3]);
  });

  it("gir en ny kolonne uten bredde snittet av de andre, som PDF-en", () => {
    prosentbredder([30, 0, 30], 3).forEach((b) => expect(b).toBeCloseTo(100 / 3));
  });

  it("flyter ikke over med store vekter", () => {
    expect(prosentbredder([1e308, 1e308], 2)).toEqual([50, 50]);
    prosentbredder([1e308, 1e308, 0], 3).forEach((b) => expect(b).toBeCloseTo(100 / 3));
  });

  it("deler likt når ingen vekter er gyldige", () => {
    expect(prosentbredder([0, "x"], 2)).toEqual([50, 50]);
  });
});

describe("flyttSkillelinje", () => {
  it("flytter bredde mellom nabokolonnene og beholder summen", () => {
    expect(flyttSkillelinje([50, 50], 0, -20)).toEqual([30, 70]);
  });

  it("lar ingen kolonne bli smalere enn minstebredden", () => {
    expect(flyttSkillelinje([50, 50], 0, 60)).toEqual([
      100 - MINSTE_KOLONNEBREDDE,
      MINSTE_KOLONNEBREDDE,
    ]);
  });

  it("lar bredden stå når nabokolonnene ikke har plass til to minstebredder", () => {
    const bredder = [3.75, 3.75, 67.5, 25];
    expect(flyttSkillelinje(bredder, 0, 5)).toBe(bredder);
  });

  it("rører ikke andre kolonner", () => {
    expect(flyttSkillelinje([20, 30, 50], 1, 10)).toEqual([20, 40, 40]);
  });
});
