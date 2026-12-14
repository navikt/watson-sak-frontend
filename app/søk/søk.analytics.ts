import { sporHendelse } from "~/analytics/analytics";

export const MORIARTY_EASTER_EGG = "moriarty";
export const SHERLOCK_EASTER_EGG = "sherlock";
export const END_CREDITS_EASTER_EGG = "end credits";

const EASTER_EGGS = new Set([MORIARTY_EASTER_EGG, SHERLOCK_EASTER_EGG, END_CREDITS_EASTER_EGG]);

type SøkeKlassifisering =
  | "Fødsels- eller D-nummer"
  | "Organisasjonsnummer"
  | "Saksnummer"
  | "PID"
  | "Easter egg"
  | "Annet";

type Søkekilde = "hurtigsøk";

export function klassifiserSøk(søketekst: string): SøkeKlassifisering {
  if (EASTER_EGGS.has(søketekst.trim().toLowerCase())) return "Easter egg";

  const utenMellomrom = søketekst.replace(/\s+/g, "");
  if (!/^[0-9]+$/.test(utenMellomrom)) return "Annet";
  if (utenMellomrom.length === 11) return "Fødsels- eller D-nummer";
  if (utenMellomrom.length === 9) return "Organisasjonsnummer";
  if (utenMellomrom.length >= 1 && utenMellomrom.length <= 4) return "Saksnummer";
  if (utenMellomrom.length === 5) return "PID";
  return "Annet";
}

type Treffintervall = "0" | "1" | "2-10" | "11+";

/** Antall treff som grovt intervall. */
export function treffintervall(antall: number): Treffintervall {
  if (antall <= 0) return "0";
  if (antall === 1) return "1";
  if (antall <= 10) return "2-10";
  return "11+";
}

export const søkAnalytics = {
  utført(kilde: Søkekilde, søketekst: string) {
    sporHendelse("søk utført", { kilde, klassifisering: klassifiserSøk(søketekst) });
  },
  /** Sendes når første side med resultater vises. Søketeksten sendes aldri, bare typen søk. */
  resultatVist(søketekst: string, totalAntall: number) {
    sporHendelse("søk resultat vist", {
      klassifisering: klassifiserSøk(søketekst),
      antallTreff: treffintervall(totalAntall),
    });
  },
  resultatValgt(søketekst: string) {
    sporHendelse("søk resultat valgt", { klassifisering: klassifiserSøk(søketekst) });
  },
};
