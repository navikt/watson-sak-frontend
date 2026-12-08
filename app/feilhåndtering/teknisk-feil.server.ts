import { data } from "react-router";
import { isSpanContextValid, trace } from "@opentelemetry/api";
import { logger } from "~/logging/logging";

type LoggetFeil = { feilId: string; utløperVed: number };
const loggedeFeil = new WeakMap<object, Map<string, LoggetFeil>>();
const FEIL_ID_LEVETID_MS = 5 * 60_000;
const MAKS_SPANS_PER_FEIL = 64;

/**
 * En feil saksbehandleren ikke kan gjøre noe med: 5xx fra backend, nettverksfeil
 * eller ugyldig svar. Alt annet (4xx, redirects, `data(...)`-svar) er kjente
 * tilstander som skal håndteres der de oppstår.
 */
export function erTekniskFeil(feil: unknown): boolean {
  if (feil instanceof Response) return feil.status >= 500;
  if (harHttpStatus(feil)) return feil.status >= 500;
  if (erDataSvar(feil)) return (feil.init?.status ?? 200) >= 500;
  return feil instanceof Error;
}

/**
 * `BackendFeilException` og subklassene (f.eks. `FilIBrukFeilException`). Sjekkes strukturelt,
 * ikke med instanceof, så det virker på tvers av moduler og i tester som mocker api.server.
 */
function harHttpStatus(feil: unknown): feil is Error & { status: number } {
  return feil instanceof Error && "status" in feil && typeof feil.status === "number";
}

function erDataSvar(feil: unknown): feil is { init: ResponseInit | null; data: unknown } {
  return !!feil && typeof feil === "object" && "init" in feil && "data" in feil;
}

function lagFeilId(): string {
  return crypto.randomUUID().slice(0, 8);
}

type Loggkontekst = {
  /** Hva vi prøvde å gjøre, f.eks. «hente historikk». Skal ikke inneholde persondata. */
  kontekst: string;
  sakId?: string | number;
  request?: Request;
};

/**
 * Logger en teknisk feil uten persondata og returnerer en feil-ID som kan vises til brukeren.
 *
 * Vi logger bevisst ikke `error.message`, stack, request-body eller query-strenger:
 * meldinger fra backend og URL-er kan inneholde fødselsnummer.
 */
export function loggTekniskFeil(feil: unknown, { kontekst, sakId, request }: Loggkontekst) {
  const aktivtSpan = trace.getActiveSpan()?.spanContext();
  const span =
    aktivtSpan && isSpanContextValid(aktivtSpan)
      ? `${aktivtSpan.traceId}:${aktivtSpan.spanId}`
      : undefined;
  const nå = Date.now();
  let cache: Map<string, LoggetFeil> | undefined;
  if (span && feil !== null && typeof feil === "object") {
    cache = loggedeFeil.get(feil) ?? new Map<string, LoggetFeil>();
    // Rydd utgåtte oppføringer ved oppslag. Svake feilreferanser og størrelsesgrensen begrenser minnebruken.
    for (const [nøkkel, oppføring] of cache) {
      if (oppføring.utløperVed <= nå) cache.delete(nøkkel);
    }
    loggedeFeil.set(feil, cache);
    const eksisterende = cache.get(span);
    if (eksisterende) return eksisterende.feilId;
  }
  const feilId = lagFeilId();
  // En delt exception kan brukes i A → B → A. Behold separate oppføringer, men ikke ubegrenset.
  if (span && cache) {
    if (cache.size >= MAKS_SPANS_PER_FEIL) {
      const eldste = cache.keys().next().value;
      if (eldste !== undefined) cache.delete(eldste);
    }
    cache.set(span, { feilId, utløperVed: nå + FEIL_ID_LEVETID_MS });
  }
  logger.error("Teknisk feil", {
    hendelse: "teknisk_feil",
    operasjon: kontekst,
    feilId,
    feiltype: feil instanceof Error ? feil.name : typeof feil,
    status: statusFra(feil),
    ...(sakId !== undefined && { sakId: String(sakId) }),
    ...(request && { sti: stiFra(request) }),
  });
  return feilId;
}

/** Bare pathname, aldri query (kan inneholde fnr). Logging skal aldri kaste. */
function stiFra(request: Request): string | undefined {
  try {
    return new URL(request.url).pathname;
  } catch {
    return undefined;
  }
}

function statusFra(feil: unknown): number | undefined {
  if (feil instanceof Response || harHttpStatus(feil)) return feil.status;
  if (erDataSvar(feil)) return feil.init?.status ?? undefined;
  return undefined;
}

/** Svarformatet actions bruker for tekniske feil. Skjemaet viser `<Feilmelding>` ved knappen. */
export type TekniskFeilSvar = {
  ok: false;
  feil: string;
  feilId: string;
  teknisk: true;
  /** `true` når vi ikke vet om endringen ble lagret. Se `erUsikker`. */
  usikker: boolean;
  /** Når handlingen gjaldt flere ting og noen ble lagret før feilen, f.eks. flere filer. */
  delvis?: string;
};

const TEKNISK_FEIL_ACTION = "Det oppstod en teknisk feil.";

/** Svar fra ingressen når den ikke fikk svar fra backend i tide. Backend kan ha fullført. */
const USIKRE_STATUSER = [502, 504];

/**
 * 🔴 Avgjør om vi vet at endringen IKKE ble lagret.
 *
 * Sikker (`false`) bare når baksystemet selv svarte med 5xx. watson-admin-api kjører
 * endringer i databasetransaksjoner, så en feil der betyr at endringen er rullet tilbake.
 *
 * Usikker (`true`) i alle andre tilfeller: nettverksfeil og tidsavbrudd (ingen svar),
 * 502 og 504 fra ingressen, og svar som ikke lot seg tolke. I det siste tilfellet svarte
 * backend OK, så endringen er sannsynligvis lagret. Usikker er det trygge valget: da ber
 * vi brukeren sjekke før et nytt forsøk, så ingenting blir lagret to ganger.
 */
export function erUsikker(feil: unknown): boolean {
  const status = statusFra(feil);
  return status === undefined || status < 500 || USIKRE_STATUSER.includes(status);
}

/**
 * Gjør en teknisk feil i en action om til et svar skjemaet kan vise, i stedet for en feilside.
 * Kjente feil (4xx, redirects) kastes videre uendret. Vi sender aldri skjemadata tilbake.
 */
export function tekniskFeilSvar(feil: unknown, loggkontekst: Loggkontekst) {
  if (!erTekniskFeil(feil)) throw feil;
  const feilId = loggTekniskFeil(feil, loggkontekst);
  return data<TekniskFeilSvar>(
    { ok: false, feil: TEKNISK_FEIL_ACTION, feilId, teknisk: true, usikker: erUsikker(feil) },
    { status: 500 },
  );
}

export type Utfall<T> =
  | { status: "ok"; data: T }
  | { status: "ingenTilgang" }
  | { status: "feil"; feilId: string };

/**
 * 🔴 Henter én seksjon av en side. Skiller tre utfall så UI-et aldri viser «tomt» når
 * hentingen feilet:
 * - `ok`: data finnes
 * - `ingenTilgang`: 403 (eller statuser i `ingenTilgangStatuser`), en gyldig tilstand
 * - `feil`: teknisk feil, logget med feil-ID
 *
 * 4xx som ikke er tilgangsfeil kastes videre, sånn som før.
 */
export async function hentEllerFeil<T>(
  hent: () => Promise<T>,
  loggkontekst: Loggkontekst & { ingenTilgangStatuser?: number[] },
): Promise<Utfall<T>> {
  const ingenTilgang = loggkontekst.ingenTilgangStatuser ?? [403];
  try {
    return { status: "ok", data: await hent() };
  } catch (feil) {
    if (harHttpStatus(feil) && ingenTilgang.includes(feil.status)) {
      return { status: "ingenTilgang" };
    }
    if (!erTekniskFeil(feil)) throw feil;
    return { status: "feil", feilId: loggTekniskFeil(feil, loggkontekst) };
  }
}

/** Som `tekniskFeilSvar`, men som `Response` for ressursruter som svarer med `Response.json`. */
export function tekniskFeilResponse(feil: unknown, loggkontekst: Loggkontekst): Response {
  const svar = tekniskFeilSvar(feil, loggkontekst);
  return Response.json(svar.data, svar.init ?? { status: 500 });
}
