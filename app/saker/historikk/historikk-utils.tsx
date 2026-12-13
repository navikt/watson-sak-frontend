import {
  ArchiveIcon,
  CheckmarkCircleIcon,
  ArrowRightIcon,
  ArrowUndoIcon,
  ClockDashedIcon,
  ClockIcon,
  DocPencilIcon,
  DownloadIcon,
  FilesIcon,
  GavelIcon,
  LinkIcon,
  PaperplaneIcon,
  PencilIcon,
  PersonGroupIcon,
  PersonIcon,
  PlusCircleIcon,
  TasklistIcon,
  TrashIcon,
  XMarkOctagonIcon,
} from "@navikt/aksel-icons";
import { BodyShort, VStack } from "@navikt/ds-react";
import type { Oppgavekodeverk } from "~/saker/handlinger/oppgavekodeverk";
import { finnOppgavetypenavn } from "~/saker/handlinger/oppgavetypenavn";
import { formaterJournalposttype } from "~/saker/handlinger/opprett-formatering";
import {
  formaterBelop,
  formaterKategori,
  formaterKilde,
  formaterMisbrukstype,
  formaterStatus,
} from "~/saker/visning";
import { POLITIDISTRIKTER } from "~/saker/politidistrikter";
import { formaterSteg } from "~/saker/visning";
import { formaterDato, NORSK_TIDSSONE } from "~/utils/date-utils";
import type { SakHendelse } from "./typer";

export function erManuellHendelse(hendelse: SakHendelse): boolean {
  return hendelse.hendelsesType === "MANUELL_HENDELSE";
}

/**
 * Bygger et oppslag fra hendelseId til foregående hendelse (kronologisk),
 * gitt en full, usortert/uslicet liste med hendelser (nyeste først).
 *
 * Trengs fordi backend kun sender ett generisk `SAK_STATUS_ENDRET` for både
 * stegendringer og arbeidsstatus(status)-endringer – vi må sammenligne
 * med forrige hendelse sitt steg/status-snapshot for å vite hva som
 * faktisk endret seg.
 */
export function lagForrigeHendelseKart(hendelser: SakHendelse[]): Map<string, SakHendelse> {
  const kart = new Map<string, SakHendelse>();
  let forrigeMedSnapshot: SakHendelse | undefined;

  for (let i = hendelser.length - 1; i >= 0; i--) {
    const hendelse = hendelser[i];
    if (forrigeMedSnapshot) {
      kart.set(hendelse.hendelseId, forrigeMedSnapshot);
    }
    if (hendelse.steg != null) {
      forrigeMedSnapshot = hendelse;
    }
  }
  return kart;
}

/** Samler filopplastinger som backend har merket som del av saksopprettelsen. */
export function grupperHistorikkHendelser(hendelser: SakHendelse[]): SakHendelse[][] {
  const grupper: SakHendelse[][] = [];
  let opplastingerVedOpprettelseLagtTil = false;

  for (const hendelse of hendelser) {
    if (
      (hendelse.hendelsesType === "SAK_TILDELT" || hendelse.hendelsesType === "SAK_OVERFORT") &&
      hendelse.delAvFlytting === true
    ) {
      continue;
    }

    if (hendelse.hendelsesType === "FIL_LASTET_OPP" && hendelse.opprettetVedSaksopprettelse) {
      if (!opplastingerVedOpprettelseLagtTil) {
        grupper.push(
          hendelser.filter(
            (kandidat) =>
              kandidat.hendelsesType === "FIL_LASTET_OPP" && kandidat.opprettetVedSaksopprettelse,
          ),
        );
        opplastingerVedOpprettelseLagtTil = true;
      }
      continue;
    }
    grupper.push([hendelse]);
  }

  return grupper;
}

/**
 * Automatisk migrerte Access-saker (f.eks. Vest) har kun én `SAK_OPPRETTET`-hendelse
 * med `opprettetAvNavn === "ACCESS_MIGRERING"` og Access-opprettelsesdato som tidspunkt.
 * For at historikken skal være lik saker fra migreringsveilederen, legges det inn et
 * «Opprettet i Watson»-innslag (`MIGRERING_PABEGYNT`) med «Utført av: Automatisk opprettet»
 * rett før «Sak opprettet», og utførende fjernes fra «Sak opprettet».
 */
export function utvidAutomatiskMigrertOpprettelse(hendelser: SakHendelse[]): SakHendelse[] {
  const harMigreringPåbegynt = hendelser.some(
    (hendelse) => hendelse.hendelsesType === "MIGRERING_PABEGYNT",
  );
  const harAutomatiskMigrertOpprettelse = hendelser.some(
    (hendelse) =>
      hendelse.hendelsesType === "SAK_OPPRETTET" && hendelse.opprettetAvNavn === "ACCESS_MIGRERING",
  );
  if (harMigreringPåbegynt || !harAutomatiskMigrertOpprettelse) return hendelser;

  return hendelser.flatMap((hendelse) => {
    if (
      hendelse.hendelsesType !== "SAK_OPPRETTET" ||
      hendelse.opprettetAvNavn !== "ACCESS_MIGRERING"
    ) {
      return [hendelse];
    }

    const opprettetIWatson: SakHendelse = {
      ...hendelse,
      hendelseId: `${hendelse.hendelseId}-migrert`,
      hendelsesType: "MIGRERING_PABEGYNT",
      tidspunkt: "",
      opprettetAvNavn: "Automatisk opprettet",
      steg: null,
      status: null,
    };
    const sakOpprettetIAccess: SakHendelse = {
      ...hendelse,
      opprettetAvNavn: null,
    };

    return [opprettetIWatson, sakOpprettetIAccess];
  });
}

export function erMigreringssakMedTilbakedatertOpprettelse(hendelser: SakHendelse[]): boolean {
  const opprettelseshendelse = hendelser.find(
    (hendelse) => hendelse.hendelsesType === "SAK_OPPRETTET",
  );
  if (!opprettelseshendelse) return false;

  const opprettelsestidspunkt = Date.parse(opprettelseshendelse.tidspunkt);
  if (Number.isNaN(opprettelsestidspunkt)) return false;

  return hendelser.some(
    (hendelse) =>
      hendelse.hendelsesType === "MIGRERING_PABEGYNT" &&
      Date.parse(hendelse.tidspunkt) > opprettelsestidspunkt,
  );
}

function diffStegOgStatus(hendelse: SakHendelse, forrigeHendelse?: SakHendelse) {
  const forrigeStatus = forrigeHendelse?.status ?? null;
  const normalisertStatus = hendelse.status ?? "AKTIV";
  const normalisertForrigeStatus = forrigeStatus ?? "AKTIV";
  return {
    stegEndret: !forrigeHendelse || hendelse.steg !== (forrigeHendelse.steg ?? null),
    statusEndret: !!forrigeHendelse && normalisertStatus !== normalisertForrigeStatus,
    forrigeStatus,
  };
}

function stegTittel(steg: SakHendelse["steg"]): string {
  if (steg === "UTREDES") return "Sak utredes";
  if (
    steg === "UTREDNING" ||
    steg === "FORVALTNING" ||
    steg === "STRAFFERETTSLIG_VURDERING" ||
    steg === "POLITI"
  ) {
    return `Sak til ${formaterSteg(steg).toLocaleLowerCase("nb-NO")}`;
  }
  return `Sak ${formaterSteg(steg).toLocaleLowerCase("nb-NO")}`;
}

function statusKortTittel(
  status: SakHendelse["status"],
  forrigeStatus: SakHendelse["status"],
): string {
  if (!status || status === "AKTIV") {
    return forrigeStatus === "I_BERO" ? "tatt ut av bero" : "gjenopptatt";
  }
  if (status === "PAAKLAGET") return "påklaget";
  return status === "I_BERO" ? "satt i bero" : "satt på vent";
}

function stegOgStatusTittel(hendelse: SakHendelse, forrigeHendelse?: SakHendelse): string {
  const { stegEndret, statusEndret, forrigeStatus } = diffStegOgStatus(hendelse, forrigeHendelse);

  if (stegEndret) {
    return stegTittel(hendelse.steg);
  }
  if (statusEndret) {
    const kort = statusKortTittel(hendelse.status, forrigeStatus);
    return `Sak ${kort}`;
  }
  return stegTittel(hendelse.steg);
}

function stegOgStatusBeskrivelse(hendelse: SakHendelse, forrigeHendelse?: SakHendelse): string {
  const { statusEndret } = diffStegOgStatus(hendelse, forrigeHendelse);
  const deler: string[] = [];

  if (hendelse.hendelsesType !== "SAK_STATUS_ENDRET" && hendelse.beskrivelse) {
    deler.push(hendelse.beskrivelse);
  }

  if (statusEndret) {
    deler.push(hendelse.status ? `Status: ${formaterStatus(hendelse.status)}` : "Status: Aktiv");
  }

  deler.push(`Steg: ${formaterSteg(hendelse.steg)}`);

  return deler.join(hendelse.hendelsesType === "SAK_STATUS_ENDRET" ? "\n" : " – ");
}

const saksendringsetiketter: Record<string, string> = {
  kategori: "Kategori",
  kilde: "Kilde",
  anmeldt_belop: "Anmeldt beløp",
  politidistrikt: "Politidistrikt",
  politiets_saksreferanse: "Politiets saksreferanse",
  misbruktype: "Misbrukstype",
  merking: "Merking",
  ytelser: "Ytelser",
  arbeidsgivere: "Arbeidsgivere",
};

function formaterSaksendringsverdi(felt: string, verdi: string): string {
  switch (felt) {
    case "kategori":
      return formaterKategori(verdi) ?? verdi;
    case "kilde":
      return formaterKilde(verdi);
    case "anmeldt_belop": {
      const belop = Number(verdi);
      return Number.isFinite(belop) ? formaterBelop(belop) : verdi;
    }
    case "politidistrikt":
      return POLITIDISTRIKTER.find((politidistrikt) => politidistrikt === verdi) ?? verdi;
    case "misbruktype":
      return formaterMisbrukstype(verdi);
    default:
      return verdi;
  }
}

function formaterSaksendringer(hendelse: SakHendelse): string | null {
  const linjer = (hendelse.saksendringer ?? []).flatMap((endring) => {
    const etikett = saksendringsetiketter[endring.felt];
    if (!etikett) return [];

    if (endring.felt === "ytelser" || endring.felt === "arbeidsgivere") {
      if (endring.fra == null || endring.til == null) return [];
      // Samme antall betyr at innholdet er endret, for eksempel en ytelse som er byttet ut.
      if (endring.fra === endring.til) return [`${etikett} endret`];
      return [`${etikett} endret fra ${endring.fra} til ${endring.til}`];
    }

    if (endring.lagtTil != null || endring.fjernet != null) {
      const deler = [
        ...(endring.lagtTil?.length
          ? [
              `lagt til ${endring.lagtTil
                .map((verdi) => formaterSaksendringsverdi(endring.felt, verdi))
                .join(", ")}`,
            ]
          : []),
        ...(endring.fjernet?.length
          ? [
              `fjernet ${endring.fjernet
                .map((verdi) => formaterSaksendringsverdi(endring.felt, verdi))
                .join(", ")}`,
            ]
          : []),
      ];
      return deler.length > 0 ? [`${etikett}: ${deler.join(", ")}`] : [];
    }

    const fra = endring.fra == null ? null : formaterSaksendringsverdi(endring.felt, endring.fra);
    const til = endring.til == null ? null : formaterSaksendringsverdi(endring.felt, endring.til);
    if (fra != null && til != null) return [`${etikett} endret fra ${fra} til ${til}`];
    if (til != null) return [`${etikett} satt til ${til}`];
    if (fra != null) return [`${etikett} fjernet (var ${fra})`];
    return [];
  });

  return linjer.length > 0 ? linjer.join("\n") : null;
}

export function formaterTidspunkt(isoString: string): string {
  try {
    return new Intl.DateTimeFormat("nb-NO", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: NORSK_TIDSSONE,
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function hendelseTittel(hendelse: SakHendelse, forrigeHendelse?: SakHendelse): string {
  switch (hendelse.hendelsesType) {
    case "SAK_OPPRETTET":
      return "Sak opprettet";
    case "AVKLARING_OPPRETTET":
      return "Avklaring opprettet";
    case "SAK_TILDELT":
      return "Sak tildelt";
    case "SAK_REDIGERT":
      return "Saksdetaljer oppdatert";
    case "STATUS_ENDRET":
    case "SAK_STATUS_ENDRET":
      return stegOgStatusTittel(hendelse, forrigeHendelse);
    case "SAKSINFORMASJON_ENDRET":
      return "Saksinformasjon endret";
    case "MOTTAKSENHET_ENDRET":
      return "Sak flyttet";
    case "VIDERESENDT_TIL_NAY_NFP":
      return "Videresendt til NAY/NFP";
    case "POLITIANMELDT":
      return "Politianmeldt";
    case "TILGANG_DELT":
      return "Tilgang delt";
    case "DELING_FJERNET":
      return "Deling fjernet";
    case "ANSVARLIG_SAKSBEHANDLER_ENDRET":
      return "Ansvarlig saksbehandler endret";
    case "YTELSE_STANSET":
      return "Ytelse stanset";
    case "SAK_SATT_PA_VENT":
      return "Sak satt på vent";
    case "SAK_SATT_I_BERO":
      return "Sak satt i bero";
    case "SAK_GJENOPPTATT":
      return hendelse.status === "I_BERO" ? "Sak tatt ut av bero" : "Sak gjenopptatt";
    case "MANUELL_HENDELSE":
      return hendelse.tittel ?? "Notat";
    case "MANUELL_HENDELSE_REDIGERT":
      return "Historikkinnslag redigert";
    case "NOTAT_SENDT":
      return "Notat opprettet i Gosys";
    case "JOURNALPOST_OPPRETTET":
      if (!hendelse.antallArkiverteDokumenter) return "Journalpost opprettet";
      return hendelse.antallArkiverteDokumenter > 1 ? "Filer arkivert" : "Fil arkivert";
    case "OPPGAVE_OPPRETTET":
      return "Oppgave opprettet";
    case "OPPGAVE_ENDRET":
      return "Oppgave oppdatert";
    case "OPPGAVE_OPPRETTET_EKSTERN":
      return "Ny oppgave";
    case "OPPGAVE_FERDIGSTILT":
      return "Oppgave ferdigstilt";
    case "FIL_LASTET_OPP":
      return "Fil lastet opp";
    case "SAK_FRISTILT":
      return "Saksbehandler fjernet";
    case "SAK_DELT":
      return "Sak delt";
    case "SAK_OVERFORT":
      return "Saksbehandler endret";
    case "SAK_RESULTAT_ENDRET":
      return hendelse.beskrivelse === "Resultat slettet" ||
        hendelse.beskrivelse === "Sakens resultat slettet"
        ? "Resultat slettet"
        : "Resultat lagret";
    case "SAK_KOBLET":
      return "Sak koblet";
    case "FIL_SLETTET":
      return "Fil slettet";
    case "DOKUMENT_OPPRETTET":
      return "Dokument opprettet";
    case "DOKUMENT_SLETTET":
      return "Dokument slettet";
    case "FIL_OMDØPT":
      return "Filnavn endret";
    case "FIL_ÅPNET":
      return "Fil åpnet";
    case "FIL_ARKIVERT":
      return "Fil arkivert";
    case "MIGRERING_PABEGYNT":
      return "Opprettet i Watson";
    case "MIGRERING_FULLFORT":
      return "Saken er ferdig flyttet";
    case "MIGRERING_ALLEREDE_FLYTTET":
      return "Koblet til sak i Access";
    case "SAK_STEG_KORRIGERT":
      return "Steg korrigert";
    default:
      return hendelse.hendelsesType;
  }
}

export function hendelseBeskrivelse(
  hendelse: SakHendelse,
  forrigeHendelse?: SakHendelse,
  oppgavekodeverk?: Oppgavekodeverk,
): string | null {
  if (hendelse.hendelsesType === "MANUELL_HENDELSE") {
    return hendelse.beskrivelse ?? null;
  }

  if (
    hendelse.hendelsesType === "MANUELL_HENDELSE_REDIGERT" ||
    hendelse.hendelsesType === "MIGRERING_PABEGYNT" ||
    hendelse.hendelsesType === "MIGRERING_FULLFORT"
  ) {
    return null;
  }

  if (hendelse.hendelsesType === "MIGRERING_ALLEREDE_FLYTTET") {
    return hendelse.opprettetIAccess
      ? `Opprinnelig opprettet i Access ${formaterDato(hendelse.opprettetIAccess)}`
      : null;
  }

  if (hendelse.hendelsesType === "SAK_STEG_KORRIGERT") {
    return [
      hendelse.korrigertFraSteg && `Fra: ${formaterSteg(hendelse.korrigertFraSteg)}`,
      hendelse.steg && `Til: ${formaterSteg(hendelse.steg)}`,
      hendelse.korrigeringBegrunnelse && `Begrunnelse: ${hendelse.korrigeringBegrunnelse}`,
      hendelse.berortSaksbehandlerNavn &&
        `Feilen ble meldt av: ${hendelse.berortSaksbehandlerNavn}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (hendelse.hendelsesType === "SAK_OVERFORT") {
    const til = hendelse.tilSaksbehandlerNavn ?? hendelse.berortSaksbehandlerNavn;
    return (
      [
        hendelse.fraSaksbehandlerNavn && `Fra: ${hendelse.fraSaksbehandlerNavn}`,
        til && `Til: ${til}`,
      ]
        .filter(Boolean)
        .join("\n") || null
    );
  }

  if (hendelse.hendelsesType === "SAK_REDIGERT") {
    return formaterSaksendringer(hendelse) ?? hendelse.beskrivelse ?? null;
  }

  if (hendelse.hendelsesType === "SAK_TILDELT") {
    return hendelse.berortSaksbehandlerNavn ? `Til: ${hendelse.berortSaksbehandlerNavn}` : null;
  }

  if (hendelse.hendelsesType === "SAK_FRISTILT") {
    return hendelse.berortSaksbehandlerNavn ? `Fjernet: ${hendelse.berortSaksbehandlerNavn}` : null;
  }

  if (hendelse.hendelsesType === "SAK_DELT") {
    return hendelse.berortSaksbehandlerNavn ? `Med: ${hendelse.berortSaksbehandlerNavn}` : null;
  }

  if (hendelse.hendelsesType === "DELING_FJERNET") {
    return hendelse.berortSaksbehandlerNavn ? `For: ${hendelse.berortSaksbehandlerNavn}` : null;
  }

  if (hendelse.hendelsesType === "SAK_KOBLET") {
    return hendelse.kobletSakId != null ? `Sak koblet til ${hendelse.kobletSakId}` : null;
  }

  if (hendelse.hendelsesType === "OPPGAVE_FERDIGSTILT") {
    const linjer: string[] = [];
    if (hendelse.oppgaveId) linjer.push(`${hendelse.oppgaveId} ble ferdigstilt i Gosys`);
    if (!hendelse.opprettetAvNavn || hendelse.opprettetAvNavn === "SYSTEM") {
      linjer.push("Utført i Gosys");
    }
    return linjer.join("\n") || null;
  }

  if (hendelse.hendelsesType === "OPPGAVE_ENDRET") {
    const linjer: string[] = [];
    if (hendelse.oppgaveId) {
      linjer.push(
        hendelse.oppgaveEndringTekst
          ? `${hendelse.oppgaveId} ble oppdatert: ${hendelse.oppgaveEndringTekst}`
          : `${hendelse.oppgaveId} ble oppdatert`,
      );
    }
    if (!hendelse.opprettetAvNavn || hendelse.opprettetAvNavn === "SYSTEM") {
      linjer.push("Utført i Gosys");
    }
    return linjer.join("\n") || null;
  }

  if (hendelse.hendelsesType === "OPPGAVE_OPPRETTET_EKSTERN") {
    const linjer: string[] = [];
    if (hendelse.oppgaveId) {
      linjer.push(
        `Oppgave ${hendelse.oppgaveId} ble opprettet utenfor Watson og koblet til denne saken`,
      );
    }
    if (!hendelse.opprettetAvNavn || hendelse.opprettetAvNavn === "SYSTEM") {
      linjer.push("Utført i Gosys");
    }
    return linjer.join("\n") || null;
  }

  if (hendelse.hendelsesType === "SAK_OPPRETTET") {
    return null;
  }

  if (
    hendelse.hendelsesType === "DOKUMENT_OPPRETTET" ||
    hendelse.hendelsesType === "DOKUMENT_SLETTET"
  ) {
    if (!hendelse.dokumentnavn) return null;
    return `${hendelse.dokumentnavn} ${hendelse.hendelsesType === "DOKUMENT_OPPRETTET" ? "opprettet" : "slettet"}`;
  }

  if (hendelse.hendelsesType === "MOTTAKSENHET_ENDRET") {
    const linjer = [
      [hendelse.fraEnhetNavn, hendelse.fraSaksbehandlerNavn].filter(Boolean).join(", "),
      [hendelse.tilEnhetNavn, hendelse.tilSaksbehandlerNavn].filter(Boolean).join(", "),
    ];
    const [fra, til] = linjer;
    return [fra && `Fra: ${fra}`, til && `Til: ${til}`].filter(Boolean).join("\n") || null;
  }

  if (hendelse.hendelsesType === "NOTAT_SENDT") {
    return hendelse.beskrivelse ?? null;
  }

  if (hendelse.hendelsesType === "JOURNALPOST_OPPRETTET" && hendelse.antallArkiverteDokumenter) {
    return [
      hendelse.antallArkiverteDokumenter > 1
        ? "Dokumenter arkivert i journalpost"
        : "Dokument arkivert i journalpost",
      hendelse.journalpostTittel,
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (hendelse.hendelsesType === "JOURNALPOST_OPPRETTET") {
    return hendelse.tittel ? `Type: ${formaterJournalposttype(hendelse.tittel)}` : null;
  }

  if (hendelse.hendelsesType === "OPPGAVE_OPPRETTET") {
    const linjer = [
      hendelse.tittel && `Type: ${finnOppgavetypenavn(hendelse.tittel, oppgavekodeverk)}`,
      hendelse.tilknyttetJournalpostId && `Tilknyttet: ${hendelse.tilknyttetJournalpostId}`,
    ].filter(Boolean);
    return linjer.join("\n") || null;
  }

  if (hendelse.hendelsesType === "SAKSINFORMASJON_ENDRET") {
    return formaterSaksendringer(hendelse) ?? hendelse.beskrivelse ?? formaterSteg(hendelse.steg);
  }

  if (
    hendelse.hendelsesType === "STATUS_ENDRET" ||
    hendelse.hendelsesType === "SAK_STATUS_ENDRET"
  ) {
    return stegOgStatusBeskrivelse(hendelse, forrigeHendelse);
  }

  if (hendelse.hendelsesType === "POLITIANMELDT") {
    const deler: string[] = [];

    if (hendelse.beskrivelse) {
      deler.push(hendelse.beskrivelse);
    }

    deler.push(`Steg: ${formaterSteg(hendelse.steg)}`);

    return deler.join(" – ");
  }

  if (
    hendelse.hendelsesType === "ANSVARLIG_SAKSBEHANDLER_ENDRET" &&
    hendelse.berortSaksbehandlerNavn &&
    hendelse.berortSaksbehandlerNavIdent &&
    hendelse.berortSaksbehandlerEnhet
  ) {
    return `Ansvarlig saksbehandler: ${hendelse.berortSaksbehandlerNavn} (${hendelse.berortSaksbehandlerNavIdent}) · ${hendelse.berortSaksbehandlerEnhet}`;
  }

  if (
    hendelse.hendelsesType === "TILGANG_DELT" &&
    hendelse.berortSaksbehandlerNavn &&
    hendelse.berortSaksbehandlerNavIdent &&
    hendelse.berortSaksbehandlerEnhet
  ) {
    return `Delt med: ${hendelse.berortSaksbehandlerNavn} (${hendelse.berortSaksbehandlerNavIdent}) · ${hendelse.berortSaksbehandlerEnhet}`;
  }

  if (
    (hendelse.hendelsesType === "SAK_SATT_PA_VENT" ||
      hendelse.hendelsesType === "SAK_SATT_I_BERO") &&
    hendelse.status
  ) {
    const deler = [`På vent: ${formaterStatus(hendelse.status)}`];

    if (hendelse.beskrivelse) {
      deler.push(hendelse.beskrivelse);
    }

    return deler.join(" – ");
  }

  if (
    hendelse.hendelsesType === "FIL_LASTET_OPP" ||
    hendelse.hendelsesType === "FIL_SLETTET" ||
    hendelse.hendelsesType === "FIL_OMDØPT" ||
    hendelse.hendelsesType === "FIL_ÅPNET" ||
    hendelse.hendelsesType === "FIL_ARKIVERT"
  ) {
    if (
      (hendelse.hendelsesType === "FIL_LASTET_OPP" || hendelse.hendelsesType === "FIL_SLETTET") &&
      hendelse.filnavn
    ) {
      return `Fil: ${hendelse.filnavn}`;
    }
    return hendelse.beskrivelse ?? null;
  }

  return null;
}

export function HendelseBullet({ hendelse }: { hendelse: SakHendelse }) {
  const iconProps = { "aria-hidden": true as const, fontSize: "1.25rem" };
  switch (hendelse.hendelsesType) {
    case "SAK_OPPRETTET":
      return <PlusCircleIcon {...iconProps} />;
    case "AVKLARING_OPPRETTET":
      return <CheckmarkCircleIcon {...iconProps} />;
    case "SAK_TILDELT":
      return <PersonIcon {...iconProps} />;
    case "SAK_KOBLET":
      return <LinkIcon {...iconProps} />;
    case "SAKSINFORMASJON_ENDRET":
      return <PencilIcon {...iconProps} />;
    case "MOTTAKSENHET_ENDRET":
    case "SAK_OVERFORT":
      return <ArrowRightIcon {...iconProps} />;
    case "VIDERESENDT_TIL_NAY_NFP":
      return <PaperplaneIcon {...iconProps} />;
    case "POLITIANMELDT":
      return <GavelIcon {...iconProps} />;
    case "TILGANG_DELT":
    case "SAK_DELT":
    case "DELING_FJERNET":
      return <PersonGroupIcon {...iconProps} />;
    case "ANSVARLIG_SAKSBEHANDLER_ENDRET":
      return <PersonIcon {...iconProps} />;
    case "YTELSE_STANSET":
      return <XMarkOctagonIcon {...iconProps} />;
    case "SAK_SATT_PA_VENT":
      return <ClockDashedIcon {...iconProps} />;
    case "SAK_SATT_I_BERO":
      return <ClockDashedIcon {...iconProps} />;
    case "SAK_GJENOPPTATT":
      return <ArrowUndoIcon {...iconProps} />;
    case "SAK_STATUS_ENDRET":
      if (hendelse.steg === "POLITI" || hendelse.steg === "ANMELDT") {
        return <GavelIcon {...iconProps} />;
      }
      if (hendelse.status) return <ClockDashedIcon {...iconProps} />;
      return <ClockIcon {...iconProps} />;
    case "NOTAT_SENDT":
      return <DocPencilIcon {...iconProps} />;
    case "JOURNALPOST_OPPRETTET":
      return hendelse.antallArkiverteDokumenter ? (
        <ArchiveIcon {...iconProps} />
      ) : (
        <DocPencilIcon {...iconProps} />
      );
    case "OPPGAVE_OPPRETTET":
      return <TasklistIcon {...iconProps} />;
    case "FIL_LASTET_OPP":
      return <FilesIcon {...iconProps} />;
    case "FIL_SLETTET":
      return <TrashIcon {...iconProps} />;
    case "DOKUMENT_OPPRETTET":
      return <PlusCircleIcon {...iconProps} />;
    case "DOKUMENT_SLETTET":
      return <TrashIcon {...iconProps} />;
    case "FIL_OMDØPT":
      return <PencilIcon {...iconProps} />;
    case "FIL_ÅPNET":
      return <DownloadIcon {...iconProps} />;
    case "FIL_ARKIVERT":
      return <ArchiveIcon {...iconProps} />;
    case "MIGRERING_PABEGYNT":
      return <FilesIcon {...iconProps} />;
    case "MIGRERING_FULLFORT":
    case "MIGRERING_ALLEREDE_FLYTTET":
      return <CheckmarkCircleIcon {...iconProps} />;
    case "SAK_STEG_KORRIGERT":
      return <ArrowUndoIcon {...iconProps} />;
    default:
      return <ClockIcon {...iconProps} />;
  }
}

export function HendelseInnhold({
  hendelse,
  beskrivelse,
  skjulAktør = false,
}: {
  hendelse: SakHendelse;
  beskrivelse: string | null;
  skjulAktør?: boolean;
}) {
  const aktør =
    skjulAktør || hendelse.opprettetAvNavn === "SYSTEM" ? null : hendelse.opprettetAvNavn;
  const innhold = (() => {
    if (!beskrivelse) return null;

    return (
      <VStack gap="space-1">
        {beskrivelse.split("\n").map((linje, indeks) => (
          <BodyShort key={`${indeks}-${linje}`} size="small">
            {linje}
          </BodyShort>
        ))}
      </VStack>
    );
  })();

  if (!aktør && !innhold) return null;

  return (
    <VStack gap="space-1">
      {innhold}
      {aktør && <BodyShort size="small">Utført av: {aktør}</BodyShort>}
    </VStack>
  );
}
