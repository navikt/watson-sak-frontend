import { useEffect, useReducer, useRef, useState } from "react";
import { BodyShort, Button, ErrorMessage, HStack, Modal, VStack } from "@navikt/ds-react";
import { useFetcher } from "react-router";
import type { OpprettetJournalpost } from "~/saker/arkiv/typer";
import { RouteConfig } from "~/routeConfig";
import { getSaksreferanse } from "~/saker/id";
import type {
  RegistrertHenleggelsesnotat,
  TillatteHandlingerResponse,
} from "~/saker/types.backend";
import { INNSENDINGSFEIL, type Innsendingstekster } from "~/feilhåndtering/feilmeldinger";
import { erTekniskFeilSvar, Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { byggLagreResultatRequest } from "../resultat-request";
import {
  byggInnsending,
  endreStatus,
  hentHandlinger,
  hentStartverdier,
  type Innsending,
  type Sakshandling,
  type Trinn,
  type Verdier,
} from "./saksflyt";
import { lagStarttilstand, saksflytReducer } from "./saksflytReducer";
import { lagSendtSaksflyt, saksflytAnalytics, type SendtSaksflyt } from "./saksflyt.analytics";
import { Avslutningsvarsel } from "./trinn/Avslutningsvarsel";
import { HenleggUtredningFlyt } from "./trinn/HenleggUtredningFlyt";
import { MenyTrinn } from "./trinn/MenyTrinn";
import { SkjemaTrinn } from "./trinn/SkjemaTrinn";
import { EnkeltvalgTrinn, SjekklisteTrinn, StatusTrinn } from "./trinn/ValgTrinn";
import { validerTrinn } from "./validering";
import { SAK_UNDER_FLYTTING_FEIL } from "~/migrering/avslutning";

export type SaksflytStart = "meny" | "endre-status";

type SaksflytModalProps = {
  sakId: string;
  /** Når saken ble opprettet (ISO-dato). Brukes bare til saksalder i analyse. */
  sakOpprettet?: string;
  tillatteHandlinger: TillatteHandlingerResponse;
  start: SaksflytStart;
  avslutningKreverFerdigFlyttet?: boolean;
  /** Notater som er registrert på saken. Brukes når henleggelsen starter på nytt. */
  registrerteNotater?: readonly RegistrertHenleggelsesnotat[];
  /** Kalles for hvert notat som journalføres, slik at Gosys-oversikten kan oppdateres. */
  onNotatJournalført?: (journalpost: OpprettetJournalpost) => void;
  onClose: () => void;
};

const lagringsfeil = "Kunne ikke lagre endringen. Last inn siden på nytt og prøv igjen.";

/** Feiltekster for handlingen som ble sendt (nr. 7a–7c i oversikten). */
function teksterForSaksflyt(handling: FormDataEntryValue | null): Innsendingstekster {
  if (handling === "endre_status") return INNSENDINGSFEIL.endreStatus;
  if (handling === "lagre_resultat") return INNSENDINGSFEIL.lagreResultat;
  return INNSENDINGSFEIL.endreSteg;
}

function trinntittel(trinn: Trinn) {
  return trinn.type === "bekreftAvslutning" ? "Avslutt sak" : trinn.tittel;
}

function primærtekst(trinn: Trinn, verdier: Verdier): string {
  return typeof trinn.primær === "function" ? trinn.primær(verdier) : trinn.primær;
}

/**
 * Den sekundære knappen. Trinn som åpner en ny del av flyten viser «Tilbake til saksbildet», og
 * trinn med `avbryt` viser «Avbryt». Begge lukker modalen. Ellers går «Tilbake» ett trinn tilbake.
 */
function sekundærknapp(trinn: Trinn, kanGåTilbake: boolean) {
  if (trinn.type === "sjekkliste" || trinn.type === "bekreftAvslutning") {
    return { tekst: "Tilbake til saksbildet", lukker: true };
  }
  if (trinn.type === "enkeltvalg" && trinn.avbryt) return { tekst: "Avbryt", lukker: true };
  return kanGåTilbake ? { tekst: "Tilbake", lukker: false } : null;
}

/**
 * Felles modal for å endre steg, registrere resultat og endre status.
 *
 * Hver handling er en liste med trinn (se `saksflyt.ts`). Modalen viser menyen, går gjennom
 * trinnene og sender alt i ett kall etter siste trinn.
 */
export function SaksflytModal({
  sakId,
  sakOpprettet,
  tillatteHandlinger,
  start,
  avslutningKreverFerdigFlyttet = false,
  registrerteNotater = [],
  onNotatJournalført,
  onClose,
}: SaksflytModalProps) {
  const fetcher = useFetcher();
  const erSubmitting = fetcher.state !== "idle";
  const venterPåSvar = useRef(false);
  const sendt = useRef<SendtSaksflyt | null>(null);
  const erLagret = useRef(false);
  // Teksten i feilmeldingen følger handlingen som faktisk ble sendt.
  const [feiltekster, settFeiltekster] = useState<Innsendingstekster>(INNSENDINGSFEIL.endreSteg);
  const [tilstand, dispatch] = useReducer(
    saksflytReducer,
    start === "endre-status"
      ? { handling: endreStatus, verdier: hentStartverdier(endreStatus, tillatteHandlinger) }
      : null,
    lagStarttilstand,
  );

  const modalRef = useRef<HTMLDialogElement>(null);
  const erÅpningSporet = useRef(false);
  useEffect(() => {
    if (erÅpningSporet.current) return;
    erÅpningSporet.current = true;
    saksflytAnalytics.åpnet(start);
  }, [start]);
  const aktivtTrinn = tilstand.fase === "trinn" ? tilstand.trinnIndeks : null;
  const aktivHandling = tilstand.fase === "trinn" ? tilstand.handling.id : null;
  // Knappen som ble trykket forsvinner når innholdet byttes. Flytt fokus til overskriften,
  // slik at skjermlesere leser den opp og tastaturbrukere starter øverst i dialogen.
  useEffect(() => {
    const dialog = modalRef.current;
    if (!dialog) return;
    const overskriftId = dialog.getAttribute("aria-labelledby");
    const overskrift = overskriftId ? document.getElementById(overskriftId) : null;
    if (overskrift) {
      overskrift.tabIndex = -1;
      overskrift.focus();
    } else {
      dialog.focus();
    }
  }, [tilstand.fase, aktivtTrinn, aktivHandling]);

  useEffect(() => {
    if (!venterPåSvar.current || fetcher.state !== "idle") return;
    venterPåSvar.current = false;
    if (
      fetcher.data &&
      typeof fetcher.data === "object" &&
      "ok" in fetcher.data &&
      fetcher.data.ok
    ) {
      erLagret.current = true;
      if (sendt.current) saksflytAnalytics.lagret(sendt.current, sakOpprettet);
      dispatch({ type: "lagret" });
    } else if (erTekniskFeilSvar(fetcher.data)) {
      if (sendt.current) saksflytAnalytics.feilet(sendt.current);
      dispatch({ type: "settFeil", feil: {} });
    } else {
      const melding =
        fetcher.data &&
        typeof fetcher.data === "object" &&
        "feil" in fetcher.data &&
        typeof fetcher.data.feil === "string"
          ? fetcher.data.feil
          : lagringsfeil;
      if (sendt.current) saksflytAnalytics.feilet(sendt.current);
      dispatch({ type: "settFeil", feil: { "": melding } });
    }
  }, [fetcher.data, fetcher.state, sakOpprettet]);

  function lukk() {
    if (erSubmitting) return;
    if (!erLagret.current) {
      saksflytAnalytics.avbrutt(start, tilstand.fase === "trinn" ? tilstand.handling.id : null);
    }
    onClose();
  }

  function send(handling: Sakshandling, verdier: Verdier, innsending?: Innsending) {
    const formData = byggInnsending(handling, verdier, tillatteHandlinger, innsending);
    if (formData.get("handling") !== "endre_status") {
      try {
        byggLagreResultatRequest(
          formData,
          tillatteHandlinger.feltskjema,
          tillatteHandlinger.tilstand.steg,
          undefined,
          tillatteHandlinger.tilstand.ytelser,
          formData.get("registrerResultat") !== "false",
        );
      } catch (feil) {
        dispatch({
          type: "settFeil",
          feil: { "": feil instanceof Error ? feil.message : "Kontroller feltene" },
        });
        return;
      }
    }
    settFeiltekster(teksterForSaksflyt(formData.get("handling")));
    sendt.current = lagSendtSaksflyt(handling, verdier, tillatteHandlinger.tilstand, innsending);
    venterPåSvar.current = true;
    fetcher.submit(formData, {
      method: "post",
      action: RouteConfig.SAKER_DETALJ.replace(":sakId", getSaksreferanse(sakId)),
    });
  }

  function velgHandling(handling: Sakshandling) {
    const verdier = hentStartverdier(handling, tillatteHandlinger);
    if (handling.trinn.length === 0) {
      if (avslutningKreverFerdigFlyttet && avslutterSaken(handling.innsending)) {
        dispatch({ type: "settFeil", feil: { "": SAK_UNDER_FLYTTING_FEIL } });
        return;
      }
      send(handling, verdier);
      return;
    }
    dispatch({ type: "velgHandling", handling, verdier, fraMeny: true });
  }

  function fortsett(trinn: Trinn, alleVerdier: Verdier, innsending?: Innsending) {
    if (tilstand.fase !== "trinn") return;
    const feil = validerTrinn(trinn, alleVerdier, tillatteHandlinger);
    if (Object.keys(feil).length > 0) {
      dispatch({ type: "settFeil", feil });
      return;
    }
    const erSisteTrinn = tilstand.trinnIndeks === tilstand.handling.trinn.length - 1;
    const sender = innsending ?? (erSisteTrinn ? tilstand.handling.innsending : undefined);
    if (avslutningKreverFerdigFlyttet && sender && avslutterSaken(sender)) {
      dispatch({ type: "settFeil", feil: { "": SAK_UNDER_FLYTTING_FEIL } });
      return;
    }
    if (sender) {
      send(tilstand.handling, tilstand.verdier, innsending);
    } else {
      dispatch({ type: "neste" });
    }
  }

  if (tilstand.fase === "kvittering") {
    return (
      <Modal ref={modalRef} open onClose={onClose} aria-label="Lagret" width="small">
        <Modal.Header />
        <Modal.Body>
          <VStack gap="space-8" align="center" className="py-6 text-center">
            <BodyShort weight="semibold">Lagret</BodyShort>
            <BodyShort textColor="subtle">
              Endringen på sak {getSaksreferanse(sakId)} er lagret.
            </BodyShort>
          </VStack>
        </Modal.Body>
        <Modal.Footer>
          <Button type="button" variant="primary" className="w-full" onClick={onClose}>
            Lukk
          </Button>
        </Modal.Footer>
      </Modal>
    );
  }

  const generellFeil = tilstand.feil[""];

  if (tilstand.fase === "meny") {
    return (
      <Modal
        ref={modalRef}
        open
        onClose={lukk}
        onBeforeClose={() => !erSubmitting}
        header={{ heading: "Endre steg eller registrer resultat" }}
        width="small"
      >
        <Modal.Body>
          <VStack gap="space-16">
            <MenyTrinn
              handlinger={hentHandlinger(tillatteHandlinger)}
              onVelg={velgHandling}
              deaktivert={erSubmitting}
            />
            <Innsendingsfeil svar={fetcher.data} tekster={feiltekster} />
            {generellFeil && <ErrorMessage showIcon>{generellFeil}</ErrorMessage>}
          </VStack>
        </Modal.Body>
      </Modal>
    );
  }

  const { handling, trinnIndeks, verdier, feil } = tilstand;
  if (handling.medNotater) {
    const årsaktrinn = handling.trinn[0];
    return (
      <HenleggUtredningFlyt
        sakId={sakId}
        handling={handling}
        verdier={verdier}
        feil={feil}
        tillatteHandlinger={tillatteHandlinger}
        registrerteNotater={registrerteNotater}
        onNotatJournalført={onNotatJournalført}
        modalRef={modalRef}
        erSubmitting={erSubmitting}
        avslutningsfeil={
          <>
            <Innsendingsfeil svar={fetcher.data} tekster={feiltekster} />
            {generellFeil && <ErrorMessage showIcon>{generellFeil}</ErrorMessage>}
          </>
        }
        onChange={(navn, verdi) => dispatch({ type: "settVerdi", navn, verdi })}
        onValiderÅrsak={() => {
          const årsaksfeil = validerTrinn(
            årsaktrinn,
            { ...verdier, ...handling.faste },
            tillatteHandlinger,
          );
          dispatch({ type: "settFeil", feil: årsaksfeil });
          return Object.keys(årsaksfeil).length === 0;
        }}
        onAvslutt={() => {
          if (avslutningKreverFerdigFlyttet) {
            dispatch({ type: "settFeil", feil: { "": SAK_UNDER_FLYTTING_FEIL } });
            return;
          }
          send(handling, verdier);
        }}
        onLukk={lukk}
      />
    );
  }
  const trinn = handling.trinn[trinnIndeks];
  const alleVerdier = { ...verdier, ...handling.faste };
  const settVerdi = (navn: string, verdi: string) => dispatch({ type: "settVerdi", navn, verdi });
  const trinnProps = {
    verdier: alleVerdier,
    feil,
    onChange: settVerdi,
    tillatteHandlinger,
  };
  const sekundær = sekundærknapp(trinn, trinnIndeks > 0 || tilstand.fraMeny);
  const primærLagrerUtenAvslutning =
    trinn.type === "skjema" && trinn.lagreUtenAvslutning?.(alleVerdier) === true;

  const erBred = handling.bredde === "medium";
  const knappebredde = erBred ? undefined : "w-full";
  const primærKnapp = (
    <Button
      type="button"
      className={knappebredde}
      variant="primary"
      loading={erSubmitting}
      onClick={() =>
        fortsett(
          trinn,
          alleVerdier,
          primærLagrerUtenAvslutning ? { handling: "lagre_resultat" } : undefined,
        )
      }
    >
      {primærtekst(trinn, alleVerdier)}
    </Button>
  );
  const sekundærKnapp = sekundær && (
    <Button
      type="button"
      className={knappebredde}
      variant="secondary"
      disabled={erSubmitting}
      onClick={sekundær.lukker ? lukk : () => dispatch({ type: "tilbake" })}
    >
      {sekundær.tekst}
    </Button>
  );

  return (
    <Modal
      ref={modalRef}
      open
      onClose={lukk}
      onBeforeClose={() => !erSubmitting}
      header={{ heading: trinntittel(trinn) }}
      width={erBred ? "medium" : "small"}
    >
      <Modal.Body>
        <VStack gap="space-16">
          {trinn.type === "sjekkliste" && <SjekklisteTrinn trinn={trinn} {...trinnProps} />}
          {trinn.type === "enkeltvalg" && <EnkeltvalgTrinn trinn={trinn} {...trinnProps} />}
          {trinn.type === "status" && <StatusTrinn trinn={trinn} {...trinnProps} />}
          {trinn.type === "skjema" && <SkjemaTrinn trinn={trinn} {...trinnProps} />}
          {(trinn.type === "bekreftAvslutning" ||
            (trinn.type === "skjema" && trinn.visAvslutningsvarsel?.(alleVerdier))) && (
            <Avslutningsvarsel />
          )}
          <Innsendingsfeil svar={fetcher.data} tekster={feiltekster} />
          {generellFeil && <ErrorMessage showIcon>{generellFeil}</ErrorMessage>}
        </VStack>
      </Modal.Body>
      <Modal.Footer>
        {erBred ? (
          <HStack justify="space-between" gap="space-8" className="w-full">
            {sekundærKnapp ?? <span />}
            {primærKnapp}
          </HStack>
        ) : (
          <VStack gap="space-8" className="w-full">
            {primærKnapp}
            {sekundærKnapp}
          </VStack>
        )}
      </Modal.Footer>
    </Modal>
  );
}

/** Innsendingen flytter saken til Avsluttet. Lagring av påklaget henleggelse avslutter ikke. */
function avslutterSaken(innsending: Innsending): boolean {
  return innsending.handling === "endre_steg_dialog" && innsending.steg === "AVSLUTTET";
}
