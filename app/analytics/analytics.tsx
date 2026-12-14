import { anonymiserUmamiPayload } from "~/analytics/anonymiser";
import { logger } from "~/logging/logging";
import { useNonce } from "~/sikkerhet/nonce";
type AnalyticsTagProps = {
  sporingId: string;
  sporingScriptUrl: string;
};

export function AnalyticsTags({ sporingId, sporingScriptUrl }: AnalyticsTagProps) {
  const nonce = useNonce();
  return (
    <>
      <script
        nonce={nonce}
        dangerouslySetInnerHTML={{
          __html: `window.watsonUmamiBeforeSend = ${anonymiserUmamiPayload.toString()};`,
        }}
      />
      <script
        nonce={nonce}
        defer
        src={sporingScriptUrl}
        data-website-id={sporingId}
        data-before-send="watsonUmamiBeforeSend"
      />
    </>
  );
}

/**
 * Data som sendes med alle hendelser, for eksempel enheten til den innloggede brukeren.
 * Settes én gang fra root-layouten. Bruk bare grove, faste verdier her, aldri identer eller navn.
 */
let fellesdata: Record<string, string> = {};

/** Setter data som skal følge med alle hendelser. Erstatter tidligere verdier. */
export function settFellesSporingsdata(data: Record<string, string>) {
  fellesdata = { ...data };
}

/** Spor en hendelse til analyseformål
 *
 * Du kan sende med et objekt med relevante data for hendelsen. Felles data, som enhet,
 * legges til automatisk. Data fra hendelsen vinner hvis samme nøkkel finnes begge steder.
 */
export function sporHendelse(hendelse: Hendelse, hendelsesdata: Record<string, unknown> = {}) {
  const data = { ...fellesdata, ...hendelsesdata };
  if (process.env.NODE_ENV === "development") {
    if (hendelse.length > 50) {
      logger.warn(
        `📊 [Analytics] Hendelse ${hendelse} er for lang. Maks lengde er 50 tegn, hendelsen er på ${hendelse.length} tegn.`,
      );
    }
    logger.info(`📊 [Analytics] ${hendelse}`, data);
    return;
  }
  if (typeof window !== "undefined" && window.umami) {
    window.umami.track(hendelse.substring(0, 50), data); // Maks lengde er 50 tegn for Umami
  }
}

export type Hendelse =
  | "side lastet på nytt grunnet ny versjon"
  | "sak opprettet"
  | "sak status endret"
  | "sak satt på vent"
  | "sak gjenopptatt"
  | "sak steg endret"
  | "sak resultat lagret"
  | "saksflyt åpnet"
  | "saksflyt avbrutt"
  | "saksflyt lagring feilet"
  | "sak redigert"
  | "fordeling utført"
  | "søk utført"
  | "søk resultat valgt"
  | "søk resultat vist"
  | "person oppslag"
  | "sak åpnet"
  | "filter brukt"
  | "journalpost opprettet"
  | "oppgave opprettet"
  | "vedlegg lastet opp"
  | "vedlegg åpnet"
  | "vedlegg omdøpt"
  | "vedlegg slettet"
  | "mappe opprettet"
  | "mappe omdøpt"
  | "mappe flyttet"
  | "mappe slettet"
  | "dokument flyttet"
  | "vedlegg flyttet"
  | "dokument opprettet"
  | "dokument formatert"
  | "dokument lastet ned"
  | "dokument sletting påbegynt"
  | "dokument slettet"
  | "dokument sletting avbrutt"
  | "kommentarpanel åpnet"
  | "kommentar oppretting startet"
  | "kommentar oppretting avbrutt"
  | "kommentar opprettet"
  | "kommentar oppretting feilet"
  | "kommentarsvar opprettet"
  | "kommentarsvar feilet"
  | "kommentar redigert"
  | "kommentar redigering feilet"
  | "kommentar slettet"
  | "kommentar sletting feilet"
  | "kommentartråd løst"
  | "kommentartråd gjenåpnet"
  | "kommentartråd status feilet"
  | "kommentar ankernavigasjon"
  | "kommentarfilter brukt"
  | "innstillinger endret"
  | "navigere"
  | "varsler åpnet"
  | "varsel markert som lest"
  | "varsler markert som lest"
  | "hurtigsøk aktivert"
  | "opprett sak bekreftelse vist"
  | "opprett sak bekreftet"
  | "opprett sak avbrutt i bekreftelse"
  | "opprett sak skjema nullstilt"
  | "send til annen enhet dialog åpnet"
  | "send til annen enhet bekreftelse vist"
  | "send til annen enhet avbrutt i bekreftelse"
  | "send til annen enhet klikket"
  | "send til annen enhet sendt"
  | "send til annen enhet sending feilet"
  | "journalpost knytt til oppgave klikket"
  | "oppgave bekreftelse vist"
  | "oppgave avbrutt i bekreftelse"
  | "søk opprett sak klikket"
  | "søk watson søk klikket"
  | "søk se alle saker klikket"
  | "migrering opprett sak klikket";
