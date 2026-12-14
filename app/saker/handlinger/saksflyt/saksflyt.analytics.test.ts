import { describe, expect, it } from "vitest";
import { endreStatus, type Sakshandling } from "./saksflyt";
import { hendelserVedLagring, lagSendtSaksflyt } from "./saksflyt.analytics";

const nyligOpprettet = new Date().toISOString();

const tilstand = (steg: "UTREDNING" | "FORVALTNING", status: "AKTIV" | "I_BERO" | null) => ({
  steg,
  status,
  statusFørBero: null,
  resultat: null,
  ytelser: [],
});

const tilForvaltning: Sakshandling = {
  id: "til-forvaltning",
  seksjon: "steg",
  etikett: "Send til forvaltning",
  faste: {},
  trinn: [],
  innsending: { handling: "endre_steg_dialog", steg: "FORVALTNING" },
};

describe("saksflyt-analytics", () => {
  it("sporer stegbytte med fra, til, handling og saksalder", () => {
    const sendt = lagSendtSaksflyt(tilForvaltning, {}, tilstand("UTREDNING", "AKTIV"));

    expect(hendelserVedLagring(sendt, nyligOpprettet)).toEqual([
      [
        "sak steg endret",
        { fra: "UTREDNING", til: "FORVALTNING", handling: "til-forvaltning", saksalder: "0-7d" },
      ],
    ]);
  });

  it("sporer at saken settes på vent", () => {
    const sendt = lagSendtSaksflyt(endreStatus, { status: "I_BERO" }, tilstand("UTREDNING", null));

    expect(hendelserVedLagring(sendt)).toEqual([
      ["sak status endret", { fra: "AKTIV", til: "I_BERO", saksalder: "ukjent" }],
      ["sak satt på vent", { fra: "AKTIV", saksalder: "ukjent" }],
    ]);
  });

  it("sporer at saken gjenopptas", () => {
    const sendt = lagSendtSaksflyt(
      endreStatus,
      { status: "__NULL__" },
      tilstand("UTREDNING", "I_BERO"),
    );

    expect(hendelserVedLagring(sendt)).toEqual([
      ["sak status endret", { fra: "I_BERO", til: "AKTIV", saksalder: "ukjent" }],
      ["sak gjenopptatt", { til: "AKTIV", saksalder: "ukjent" }],
    ]);
  });

  it("sporer lagret resultat uten stegbytte", () => {
    const sendt = lagSendtSaksflyt(tilForvaltning, {}, tilstand("FORVALTNING", "AKTIV"), {
      handling: "lagre_resultat",
    });

    expect(hendelserVedLagring(sendt)).toEqual([
      [
        "sak resultat lagret",
        { handling: "til-forvaltning", steg: "FORVALTNING", saksalder: "ukjent" },
      ],
    ]);
  });

  it("sender aldri skjemaverdier som beløp eller fritekst", () => {
    const sendt = lagSendtSaksflyt(
      tilForvaltning,
      { "ytelse.abc.belop": "12345", "politi.begrunnelse": "hemmelig tekst" },
      tilstand("UTREDNING", "AKTIV"),
    );

    const data = JSON.stringify(hendelserVedLagring(sendt));
    expect(data).not.toContain("12345");
    expect(data).not.toContain("hemmelig tekst");
  });
});
