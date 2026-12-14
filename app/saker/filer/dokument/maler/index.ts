import type { DokumentInnhold } from "~/saker/filer/typer";
import type { KontrollsakSteg } from "~/saker/types.backend";
import { anmeldelsemal } from "./anmeldelse";
import { arbeidRapportmal } from "./arbeid";
import { ensligForsørgerRapportmal } from "./enslig-forsørger";
import { innhentingsbrevmal } from "./innhentingsbrev";
import {
  innhentingArbeidstilsynetMal,
  innhentingBostyrerMal,
  innhentingGrensekontrollMal,
  purrebrevMal,
  purrebrevNr2Mal,
} from "./innhentingsmaler";
import {
  orienteringAnmeldelseMal,
  orienteringAvsluttetInnhentingKontoMal,
  orienteringHenleggelseMal,
  orienteringInnhentingKontoMal,
  orienteringInnhentingValutaregisterMal,
} from "./orienteringsbrev";
import { utlandRapportmal } from "./utland";

/** Identifiserer hvilken mal som skal brukes til å opprette et nytt dokument. */
export type MalId =
  | "arbeid"
  | "enslig-forsørger"
  | "utland"
  | "innhentingsbrev"
  | "innhenting-arbeidstilsynet"
  | "innhenting-bostyrer"
  | "innhenting-grensekontroll"
  | "purrebrev"
  | "purrebrev-nr-2"
  | "anmeldelse"
  | "orientering-innhenting-konto"
  | "orientering-innhenting-valutaregister"
  | "orientering-avsluttet-innhenting-konto"
  | "orientering-anmeldelse"
  | "orientering-henleggelse";

export type MalValg = {
  malId: MalId;
  erStraffesak: boolean;
};

/**
 * Rapportmaler finnes i en straffesak- og en ikke-straffesak-variant.
 * Brevmaler har bare én variant og brukes i begge sakstyper.
 */
export type MalKategori = "rapport" | "brev";

/** Hvor malen vises i velgeren. Brevmalene grupperes etter formål. */
export type MalGruppe = "rapport" | "anmeldelse" | "innhenting" | "purring" | "orientering";

const UTREDNINGSSTEG: KontrollsakSteg[] = ["UTREDNING", "UTREDES"];
const STRAFFERETTSLIG_STEG: KontrollsakSteg[] = ["STRAFFERETTSLIG_VURDERING"];

/**
 * Hvilke steg malen kan brukes i. Kontrollrapporter hører til utredningen,
 * anmeldelsen til strafferettslig vurdering. Orienteringsbrev til bruker følger
 * steget de hører til, og sendes før saken avsluttes. `null` betyr alle steg.
 */
const MAL_STEG: Record<MalId, KontrollsakSteg[] | null> = {
  arbeid: UTREDNINGSSTEG,
  "enslig-forsørger": UTREDNINGSSTEG,
  utland: UTREDNINGSSTEG,
  innhentingsbrev: null,
  "innhenting-arbeidstilsynet": null,
  "innhenting-bostyrer": null,
  "innhenting-grensekontroll": null,
  purrebrev: null,
  "purrebrev-nr-2": null,
  anmeldelse: STRAFFERETTSLIG_STEG,
  "orientering-innhenting-konto": UTREDNINGSSTEG,
  "orientering-innhenting-valutaregister": UTREDNINGSSTEG,
  "orientering-avsluttet-innhenting-konto": UTREDNINGSSTEG,
  "orientering-anmeldelse": STRAFFERETTSLIG_STEG,
  "orientering-henleggelse": STRAFFERETTSLIG_STEG,
};

/** Maler som er skjult bak feature-flagget `watson-sak-nye-innhentingsmaler`. */
export const NYE_INNHENTINGSMALER: readonly MalId[] = [
  "innhenting-arbeidstilsynet",
  "innhenting-bostyrer",
  "innhenting-grensekontroll",
  "purrebrev",
  "purrebrev-nr-2",
];

export function erMalTilgjengelig(malId: MalId, steg: KontrollsakSteg): boolean {
  const tillatteSteg = MAL_STEG[malId];
  return tillatteSteg === null || tillatteSteg.includes(steg);
}

/** Menneskelesbare navn på malene, til bruk i velgere i UI. */
export const MAL_NAVN: Record<MalId, string> = {
  arbeid: "Kontrollrapport – Arbeid",
  "enslig-forsørger": "Kontrollrapport – Enslig forsørger",
  utland: "Kontrollrapport – Utland",
  innhentingsbrev: "Innhentingsbrev",
  "innhenting-arbeidstilsynet": "Innhenting – Arbeidstilsynet",
  "innhenting-bostyrer": "Innhenting – Bostyrer",
  "innhenting-grensekontroll": "Innhenting – Grense- og territorialkontrollsystemet",
  purrebrev: "Purrebrev",
  "purrebrev-nr-2": "Purrebrev nr. 2",
  anmeldelse: "Anmeldelse",
  "orientering-innhenting-konto": "Orientering om innhenting av kontoopplysninger",
  "orientering-innhenting-valutaregister": "Orientering om innhenting fra Valutaregisteret",
  "orientering-avsluttet-innhenting-konto": "Orientering om avsluttet undersøkelse",
  "orientering-anmeldelse": "Orientering om anmeldelse",
  "orientering-henleggelse": "Orientering om at saken ikke anmeldes",
};

/** Undertekst for brevmaler i velgeren. Rapportmaler viser sakstypen i stedet. */
export const BREVMAL_BESKRIVELSE: Partial<Record<MalId, string>> = {
  innhentingsbrev: "Hente inn opplysninger fra eksterne parter",
  "innhenting-arbeidstilsynet": "Hente inn opplysninger fra Arbeidstilsynet",
  "innhenting-bostyrer": "Hente inn opplysninger fra bostyrer",
  "innhenting-grensekontroll": "Hente inn opplysninger om grensepasseringer",
  purrebrev: "Første påminnelse",
  "purrebrev-nr-2": "Andre påminnelse, med varsel om anmeldelse",
  anmeldelse: "Anmelde forholdet til politiet",
  "orientering-innhenting-konto": "Orientere bruker om at vi henter kontoopplysninger",
  "orientering-innhenting-valutaregister": "Orientere bruker om oppslag i Valutaregisteret",
  "orientering-avsluttet-innhenting-konto": "Orientere bruker om at undersøkelsen er avsluttet",
  "orientering-anmeldelse": "Orientere bruker om at saken er anmeldt",
  "orientering-henleggelse": "Orientere bruker om at saken ikke anmeldes",
};

export const MAL_KATEGORI: Record<MalId, MalKategori> = {
  arbeid: "rapport",
  "enslig-forsørger": "rapport",
  utland: "rapport",
  innhentingsbrev: "brev",
  "innhenting-arbeidstilsynet": "brev",
  "innhenting-bostyrer": "brev",
  "innhenting-grensekontroll": "brev",
  purrebrev: "brev",
  "purrebrev-nr-2": "brev",
  anmeldelse: "brev",
  "orientering-innhenting-konto": "brev",
  "orientering-innhenting-valutaregister": "brev",
  "orientering-avsluttet-innhenting-konto": "brev",
  "orientering-anmeldelse": "brev",
  "orientering-henleggelse": "brev",
};

export const MAL_GRUPPE: Record<MalId, MalGruppe> = {
  arbeid: "rapport",
  "enslig-forsørger": "rapport",
  utland: "rapport",
  anmeldelse: "anmeldelse",
  innhentingsbrev: "innhenting",
  "innhenting-arbeidstilsynet": "innhenting",
  "innhenting-bostyrer": "innhenting",
  "innhenting-grensekontroll": "innhenting",
  purrebrev: "purring",
  "purrebrev-nr-2": "purring",
  "orientering-innhenting-konto": "orientering",
  "orientering-innhenting-valutaregister": "orientering",
  "orientering-avsluttet-innhenting-konto": "orientering",
  "orientering-anmeldelse": "orientering",
  "orientering-henleggelse": "orientering",
};

const MAL_BYGGERE: Record<MalId, (valg: { erStraffesak: boolean }) => DokumentInnhold> = {
  arbeid: arbeidRapportmal,
  "enslig-forsørger": ensligForsørgerRapportmal,
  utland: utlandRapportmal,
  innhentingsbrev: innhentingsbrevmal,
  "innhenting-arbeidstilsynet": innhentingArbeidstilsynetMal,
  "innhenting-bostyrer": innhentingBostyrerMal,
  "innhenting-grensekontroll": innhentingGrensekontrollMal,
  purrebrev: purrebrevMal,
  "purrebrev-nr-2": purrebrevNr2Mal,
  anmeldelse: anmeldelsemal,
  "orientering-innhenting-konto": orienteringInnhentingKontoMal,
  "orientering-innhenting-valutaregister": orienteringInnhentingValutaregisterMal,
  "orientering-avsluttet-innhenting-konto": orienteringAvsluttetInnhentingKontoMal,
  "orientering-anmeldelse": orienteringAnmeldelseMal,
  "orientering-henleggelse": orienteringHenleggelseMal,
};

/** Bygger dokumentinnhold for en gitt mal. `erStraffesak` ignoreres for brevmaler. */
export function byggMalInnhold({ malId, erStraffesak }: MalValg): DokumentInnhold {
  return MAL_BYGGERE[malId]({ erStraffesak });
}
