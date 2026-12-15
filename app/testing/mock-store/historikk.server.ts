import type { KontrollsakResponse, KontrollsakSteg } from "~/saker/types.backend";
import type { SakHendelse } from "~/saker/historikk/typer";
import type { MockState } from "./session.server";

type BackendHendelsestype =
  | "SAK_OPPRETTET"
  | "AVKLARING_OPPRETTET"
  | "SAK_TILDELT"
  | "SAK_DELT"
  | "DELING_FJERNET"
  | "SAK_FRISTILT"
  | "SAK_OVERFORT"
  | "SAK_KOBLET"
  | "STATUS_ENDRET"
  | "SAKSINFORMASJON_ENDRET"
  | "MOTTAKSENHET_ENDRET"
  | "VIDERESENDT_TIL_NAY_NFP"
  | "POLITIANMELDT"
  | "TILGANG_DELT"
  | "ANSVARLIG_SAKSBEHANDLER_ENDRET"
  | "YTELSE_STANSET"
  | "SAK_SATT_PA_VENT"
  | "SAK_SATT_I_BERO"
  | "SAK_GJENOPPTATT"
  | "MANUELL_HENDELSE"
  | "NOTAT_SENDT"
  | "JOURNALPOST_OPPRETTET"
  | "OPPGAVE_OPPRETTET"
  | "OPPGAVE_ENDRET"
  | "OPPGAVE_OPPRETTET_EKSTERN"
  | "OPPGAVE_FERDIGSTILT"
  | "FIL_LASTET_OPP"
  | "FIL_ARKIVERT"
  | "FIL_OMDØPT"
  | "FIL_SLETTET"
  | "DOKUMENT_OPPRETTET"
  | "DOKUMENT_SLETTET"
  | "SAK_STEG_KORRIGERT";

function lagId(state: MockState): string {
  return `00000000-0000-4000-8000-${String(state.nesteHistorikkId++).padStart(12, "0")}`;
}

function leggTilBackendHendelse(
  state: MockState,
  sakId: string,
  type: BackendHendelsestype,
  snapshot: Omit<SakHendelse, "hendelseId" | "tidspunkt" | "hendelsesType" | "sakId">,
  tidspunkt?: string,
): SakHendelse {
  const numeriskSakId = Number(sakId);
  const hendelse: SakHendelse = {
    hendelseId: lagId(state),
    tidspunkt: tidspunkt ?? new Date().toISOString(),
    hendelsesType: type,
    sakId: Number.isNaN(numeriskSakId) ? null : numeriskSakId,
    ...snapshot,
  };

  const eksisterende = state.historikk.get(sakId) ?? [];
  eksisterende.push(hendelse);
  state.historikk.set(sakId, eksisterende);

  return hendelse;
}

/** Løpenummeret i mock-ID-en, som øker for hver hendelse som opprettes */
function opprettelsesnummer(hendelseId: string): number {
  return Number(hendelseId.split("-").at(-1));
}

/**
 * Hent historikken for en sak, sortert med nyeste først.
 *
 * Speiler backend (`ORDER BY hendelsestidspunkt DESC, opprettet_tidspunkt DESC`):
 * Ved likt tidspunkt kommer hendelsen som ble opprettet sist først. Redigering
 * endrer ikke opprettelsesrekkefølgen.
 */
export function hentHistorikk(state: MockState, sakId: string): SakHendelse[] {
  const hendelser = state.historikk.get(sakId) ?? [];
  return [...hendelser].sort((a, b) => {
    const tidspunktSortering = new Date(b.tidspunkt).getTime() - new Date(a.tidspunkt).getTime();

    if (tidspunktSortering !== 0) {
      return tidspunktSortering;
    }

    return opprettelsesnummer(b.hendelseId) - opprettelsesnummer(a.hendelseId);
  });
}

function lagSnapshotFraKontrollsak(
  sak: KontrollsakResponse,
  overstyringer: Partial<Pick<SakHendelse, "steg" | "status" | "beskrivelse">> = {},
): Omit<SakHendelse, "hendelseId" | "tidspunkt" | "hendelsesType" | "sakId"> {
  return {
    kategori: sak.kategori,
    prioritet: sak.prioritet,
    steg: sak.steg,
    status: sak.status,
    ytelseTyper: sak.ytelser.map((ytelse) => ytelse.type),
    ...overstyringer,
  };
}

export function leggTilHendelse(
  state: MockState,
  sak: KontrollsakResponse,
  type: Exclude<BackendHendelsestype, "SAK_OPPRETTET" | "AVKLARING_OPPRETTET" | "MANUELL_HENDELSE">,
  tidspunkt?: string,
  metadata?: Pick<
    SakHendelse,
    | "berortSaksbehandlerNavn"
    | "berortSaksbehandlerNavIdent"
    | "berortSaksbehandlerEnhet"
    | "kobletSakId"
    | "oppgaveId"
    | "oppgaveEndringTekst"
    | "oppgaveTema"
    | "tilknyttetJournalpostId"
    | "fraEnhetNavn"
    | "fraSaksbehandlerNavn"
    | "tilEnhetNavn"
    | "tilSaksbehandlerNavn"
    | "delAvFlytting"
    | "status"
    | "beskrivelse"
    | "tittel"
    | "opprettetAvNavn"
    | "opprettetVedSaksopprettelse"
    | "saksendringer"
    | "filnavn"
    | "dokumentnavn"
  >,
) {
  return leggTilBackendHendelse(
    state,
    String(sak.id),
    type,
    {
      ...lagSnapshotFraKontrollsak(sak),
      ...metadata,
    },
    tidspunkt,
  );
}

export function leggTilManuellHendelse(
  state: MockState,
  sak: KontrollsakResponse,
  tittel: string,
  beskrivelse: string,
  tidspunkt: string,
  opprettetAvNavn?: string,
): SakHendelse {
  const sakIdKey = String(sak.id);
  const hendelse: SakHendelse = {
    hendelseId: lagId(state),
    tidspunkt,
    hendelsesType: "MANUELL_HENDELSE",
    sakId: sak.id,
    tittel,
    beskrivelse,
    opprettetAvNavn,
    ...lagSnapshotFraKontrollsak(sak),
  };

  const eksisterende = state.historikk.get(sakIdKey) ?? [];
  eksisterende.push(hendelse);
  state.historikk.set(sakIdKey, eksisterende);

  return hendelse;
}

export function redigerManuellHendelse(
  state: MockState,
  sakId: string,
  hendelseId: string,
  tittel: string,
  beskrivelse: string,
  tidspunkt: string,
): SakHendelse | null {
  const hendelser = state.historikk.get(sakId) ?? [];
  const hendelse = hendelser.find(
    (h) => h.hendelseId === hendelseId && h.hendelsesType === "MANUELL_HENDELSE",
  );

  if (!hendelse) return null;

  hendelse.tittel = tittel;
  hendelse.beskrivelse = beskrivelse;
  hendelse.tidspunkt = tidspunkt;

  return hendelse;
}

export function slettManuellHendelse(state: MockState, sakId: string, hendelseId: string): boolean {
  const hendelser = state.historikk.get(sakId) ?? [];
  const index = hendelser.findIndex(
    (h) => h.hendelseId === hendelseId && h.hendelsesType === "MANUELL_HENDELSE",
  );

  if (index === -1) return false;

  hendelser.splice(index, 1);
  return true;
}

/** Generer initial historikk for et sett med saker. Returnerer oppdatert nesteId. */
export function genererHistorikkForSaker(
  saker: KontrollsakResponse[],
  historikk: Map<string, SakHendelse[]>,
  nesteId: number,
): number {
  const tempState: MockState = {
    kontrollsaker: [],
    mineKontrollsaker: [],
    historikk,
    tommeDokumentområder: new Set(),
    dokumenter: new Map(),
    dokumentInnhold: new Map(),
    dokumentHistorikk: new Map(),
    dokumentKommentarer: new Map(),
    filer: new Map(),
    mapper: new Map(),
    journalposter: new Map(),
    henleggelsesnotater: new Map(),
    varsler: [],
    nesteFordelingssakId: 0,
    nesteHistorikkId: nesteId,
    migreringTildelinger: new Map(),
  };

  for (const sak of saker) {
    const opprettetSnapshot: Partial<Pick<SakHendelse, "steg" | "status">> = {
      steg: "OPPRETTET",
      status: null,
    };

    leggTilBackendHendelse(
      tempState,
      String(sak.id),
      "SAK_OPPRETTET",
      lagSnapshotFraKontrollsak(sak, opprettetSnapshot),
      sak.opprettet,
    );

    const tidspunkt = lagTidspunkter(sak);

    if (sak.saksbehandlere.eier) {
      leggTilBackendHendelse(
        tempState,
        String(sak.id),
        "SAK_TILDELT",
        lagSnapshotFraKontrollsak(sak, opprettetSnapshot),
        tidspunkt.tildelt,
      );
    }

    for (const saksbehandler of sak.saksbehandlere.deltMed) {
      leggTilBackendHendelse(
        tempState,
        String(sak.id),
        "TILGANG_DELT",
        {
          ...lagSnapshotFraKontrollsak(sak, opprettetSnapshot),
          berortSaksbehandlerNavn: saksbehandler.navn,
          berortSaksbehandlerNavIdent: saksbehandler.navIdent,
          berortSaksbehandlerEnhet: saksbehandler.enhet ?? undefined,
        },
        tidspunkt.delt,
      );
    }

    leggTilStatushistorikk(tempState, sak, tidspunkt);

    if (sak === saker[0]) {
      leggTilBackendHendelse(
        tempState,
        String(sak.id),
        "OPPGAVE_ENDRET",
        {
          ...lagSnapshotFraKontrollsak(sak),
          oppgaveId: "123456789",
          oppgaveEndringTekst: "Frist endret fra 01.11.2026 til 15.11.2026",
          opprettetAvNavn: "Kari Nordmann",
        },
        tidspunkt.avsluttet,
      );
      leggTilBackendHendelse(
        tempState,
        String(sak.id),
        "OPPGAVE_OPPRETTET_EKSTERN",
        {
          ...lagSnapshotFraKontrollsak(sak),
          oppgaveId: "987654321",
          opprettetAvNavn: "SYSTEM",
        },
        tidspunkt.avsluttet,
      );
    }
  }

  return tempState.nesteHistorikkId;
}

function lagTidspunkter(sak: KontrollsakResponse) {
  const opprettet = new Date(sak.opprettet).getTime();
  const oppdatert = sak.oppdatert ? new Date(sak.oppdatert).getTime() : Number.NaN;
  const slutt =
    Number.isFinite(oppdatert) && oppdatert > opprettet
      ? oppdatert
      : opprettet + 4 * 60 * 60 * 1000;
  const tidspunktVed = (andel: number) =>
    new Date(opprettet + (slutt - opprettet) * andel).toISOString();

  return {
    tildelt: tidspunktVed(0.15),
    delt: tidspunktVed(0.25),
    utredes: tidspunktVed(0.5),
    avsluttet: tidspunktVed(1),
  };
}

function leggTilStatushistorikk(
  state: MockState,
  sak: KontrollsakResponse,
  tidspunkt: ReturnType<typeof lagTidspunkter>,
) {
  const sakId = String(sak.id);
  const leggTil = (
    type: BackendHendelsestype,
    steg: KontrollsakSteg,
    hendelseTidspunkt: string,
    beskrivelse?: string,
  ) =>
    leggTilBackendHendelse(
      state,
      sakId,
      type,
      lagSnapshotFraKontrollsak(sak, {
        steg,
        status: type === "SAK_SATT_PA_VENT" || type === "SAK_SATT_I_BERO" ? sak.status : null,
        beskrivelse,
      }),
      hendelseTidspunkt,
    );

  if (sak.steg === "OPPRETTET") {
    return;
  }

  leggTil("STATUS_ENDRET", "UTREDES", tidspunkt.utredes, "Saken er satt under utredning.");

  switch (sak.steg) {
    case "UTREDES":
      if (sak.status) {
        leggTil(
          sak.status === "I_BERO" ? "SAK_SATT_I_BERO" : "SAK_SATT_PA_VENT",
          "UTREDES",
          tidspunkt.avsluttet,
          "Avventer nødvendig avklaring før arbeidet kan fortsette.",
        );
      }
      return;
    case "FORVALTNING":
      leggTil(
        "STATUS_ENDRET",
        "FORVALTNING",
        tidspunkt.avsluttet,
        "Saken er sendt til forvaltning.",
      );
      return;
    case "STRAFFERETTSLIG_VURDERING":
      leggTil(
        "STATUS_ENDRET",
        "STRAFFERETTSLIG_VURDERING",
        tidspunkt.avsluttet,
        "Saken er sendt til strafferettslig vurdering.",
      );
      return;
    case "POLITI":
      leggTil("POLITIANMELDT", "POLITI", tidspunkt.avsluttet, "Forholdet er anmeldt til politiet.");
      return;
    case "AVSLUTTET":
      leggTil(
        "STATUS_ENDRET",
        "AVSLUTTET",
        tidspunkt.avsluttet,
        "Saken er ferdigbehandlet og avsluttet.",
      );
      return;
  }
}

/**
 * Korrigering av stegbytter (TH-226). Snapshotet viser saken etter korrigeringen, som i backend. Historikken viser
 * korrigeringen som utført av Team Holmes, uten begrunnelse.
 */
export function leggTilKorrigeringshendelse(
  state: MockState,
  sak: KontrollsakResponse,
  metadata: Pick<SakHendelse, "korrigertFraSteg" | "berortSaksbehandlerNavn">,
): SakHendelse {
  return leggTilBackendHendelse(state, String(sak.id), "SAK_STEG_KORRIGERT", {
    ...lagSnapshotFraKontrollsak(sak),
    beskrivelse: null,
    opprettetAvNavn: "Team Holmes",
    ...metadata,
  });
}
