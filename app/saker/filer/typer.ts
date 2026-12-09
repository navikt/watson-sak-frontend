/**
 * Plate/Slate-dokument lagret som JSON. Formatet er en liste av noder
 * (Slate Value), der hver node har «type» og «children».
 * Vi holder typen løs slik at server-koden ikke trenger å importere editor-pakken.
 */
export type DokumentInnhold = Record<string, unknown>[];

/** Referanse til et dokument (id + tittel) — brukes til å vise hvor et vedlegg er i bruk. */
export type DokumentReferanse = {
  id: string;
  tittel: string;
};

export type PdfStatus =
  | "IKKE_AKTUELL"
  | "VENTER"
  | "KLAR"
  | "FEILET"
  | "IKKE_STOTTET"
  | "IKKE_GENERERT";

/** Metadata for en opplastet fil tilknyttet en kontrollsak. */
export type FilResponse = {
  id: string;
  filnavn: string;
  storrelse: number;
  contentType: string;
  opprettetAv: string;
  opprettet: string;
  pdfStatus: PdfStatus;
  /** Dokumentene (om noen) der filen er satt inn som bilde. Tom liste betyr at filen ikke er i bruk. */
  bruktIDokumenter: DokumentReferanse[];
  /** Tidspunkt filen ble arkivert (inkludert i en journalpost). Undefined/null betyr at filen ikke er arkivert. */
  arkivert?: string | null;
  arkivertAv?: string | null;
  /** Journalpost-IDen (fra Dokarkiv) filen ble arkivert på. */
  arkivertJournalpostId?: string | null;
  /** Satt hvis filen er en PDF generert fra et dokument ved arkivering — id til kildedokumentet. */
  arkivertFraDokumentId?: string | null;
  /** Satt hvis filen er en PDF generert fra en opplastet Word-fil ved arkivering — id til kildefilen. */
  arkivertFraFilId?: string | null;
  /** Mappestien filen ligger i, f.eks. «Bank/Kontoutskrifter». Null/undefined betyr rotnivå. */
  mappe?: string | null;
  /** Satt når filen ble lastet opp fra dokumenteditoren som bilde. */
  lastetOppFraDokument?: boolean;
};

/** En mappe i Filer-området. Stien er full sti fra rot, med «/» mellom nivåene. */
export type MappeResponse = {
  sti: string;
  opprettetAv: string;
  opprettet: string;
};

/** Referanse til en journalpost opprettet fra saken. */
export type JournalpostReferanse = {
  journalpostId: string;
  journalposttype: string;
  tittel: string;
  opprettet: string;
};

/** Node i dokumentlisten for en sak. */
export type DokumentNode = {
  id: string;
  tittel: string;
  opprettetAv: string;
  opprettetDato: string;
  endretAv: string;
  endretDato: string;
  låsAv: string | null;
  arkivert?: string | null;
  arkivertAv?: string | null;
  arkivertJournalpostId?: string | null;
  /** Mappestien dokumentet ligger i. Null/undefined betyr rotnivå. */
  mappe?: string | null;
};

/** Et fullstendig dokument inkludert innhold, hentet for editoren. */
export type Dokument = {
  id: string;
  tittel: string;
  innhold: DokumentInnhold;
  opprettetAv: string;
  opprettetDato: string;
  endretAv: string;
  endretDato: string;
  låsAv: string | null;
  arkivert?: string | null;
  arkivertAv?: string | null;
  arkivertJournalpostId?: string | null;
};

/** Lett historikkpunkt. Innhold hentes først når saksbehandleren åpner forhåndsvisningen. */
export type DokumentHistorikkNode = {
  id: string;
  tittel: string;
  endretAvIdent: string;
  endretAvNavn: string;
  endretTidspunkt: string;
};

export type DokumentHistorikk = DokumentHistorikkNode & {
  innhold: DokumentInnhold;
};

export type DokumentHistorikkSide = {
  items: DokumentHistorikkNode[];
  page: number;
  size: number;
  totalItems: number;
  totalPages: number;
};
