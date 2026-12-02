import { CheckmarkCircleFillIcon } from "@navikt/aksel-icons";
import {
  Alert,
  BodyShort,
  Button,
  Heading,
  Modal,
  Table,
  TextField,
  VStack,
} from "@navikt/ds-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFetcher, useRevalidator } from "react-router";
import { Innsendingsfeil, erTekniskFeilSvar } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { formaterFødselsnummer } from "~/utils/string-utils";
import type { AlleredeFlyttetActionSvar } from "./MigreringSide.server";
import type { AlleredeFlyttetForhandsvisning, MigreringKandidat } from "./types";

type Intent = "finn-allerede-flyttet" | "lagre-allerede-flyttet";
type TekniskFeil = {
  ok: false;
  feil: string;
  feilId: string;
  teknisk: true;
  usikker: boolean;
};
type FetcherSvar = AlleredeFlyttetActionSvar | TekniskFeil;

type ModalFeil = { type: "felt"; tekst: string } | { type: "alert"; tekst: string };

function formaterDato(iso: string): string {
  const treff = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return treff ? `${treff[3]}.${treff[2]}.${treff[1]}` : iso;
}

function feilmeldingForStatus(status: 404 | 409): string {
  return status === 404
    ? "Fant ikke saken. Kontroller saks-ID og prøv igjen."
    : "Saken er allerede koblet til en sak i Access, eller Access-saken er allerede påbegynt.";
}

export function AlleredeFlyttetModal({
  kandidat,
  onLukk,
}: {
  kandidat: MigreringKandidat;
  onLukk: () => void;
}) {
  const fetcher = useFetcher<FetcherSvar>();
  const { revalidate } = useRevalidator();
  const [sakId, setSakId] = useState("");
  const [visning, setVisning] = useState<"finn" | "kontroller" | "suksess">("finn");
  const [forhandsvisning, setForhandsvisning] = useState<AlleredeFlyttetForhandsvisning | null>(
    null,
  );
  const [feil, setFeil] = useState<ModalFeil | null>(null);
  const [tekniskFeil, setTekniskFeil] = useState<TekniskFeil | null>(null);
  // Henting er trygg å prøve på nytt. Bare lagring kan ha usikkert utfall.
  const [tekniskFeilVedLagring, setTekniskFeilVedLagring] = useState(false);
  const [aktivIntent, setAktivIntent] = useState<Intent | null>(null);
  const dataVedInnsending = useRef<FetcherSvar | undefined>(undefined);
  const modalRef = useRef<HTMLDialogElement>(null);
  const sender = fetcher.state !== "idle";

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
  }, [visning]);

  useEffect(() => {
    const svar = fetcher.data;
    if (!aktivIntent || fetcher.state !== "idle" || !svar || svar === dataVedInnsending.current) {
      return;
    }
    dataVedInnsending.current = svar;

    if (erTekniskFeilSvar(svar)) {
      setTekniskFeil(svar as TekniskFeil);
      setTekniskFeilVedLagring(aktivIntent === "lagre-allerede-flyttet");
      setFeil(null);
      setAktivIntent(null);
      return;
    }
    if (svar.intent !== aktivIntent) return;

    setAktivIntent(null);
    setTekniskFeil(null);
    if (!svar.ok) {
      if (svar.status === 404 || svar.status === 409) {
        const tekst = feilmeldingForStatus(svar.status);
        setFeil(
          aktivIntent === "finn-allerede-flyttet"
            ? { type: "felt", tekst }
            : { type: "alert", tekst },
        );
      } else {
        setFeil({
          type: svar.felt === "sakId" ? "felt" : "alert",
          tekst: svar.feltFeil ?? "Det oppstod en teknisk feil. Prøv igjen.",
        });
      }
      return;
    }

    setFeil(null);
    if (svar.intent === "finn-allerede-flyttet") {
      setForhandsvisning(svar.data);
      setVisning("kontroller");
    } else {
      setVisning("suksess");
      revalidate();
    }
  }, [aktivIntent, fetcher.data, fetcher.state, revalidate]);

  function sendInn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const intent: Intent = visning === "finn" ? "finn-allerede-flyttet" : "lagre-allerede-flyttet";
    if (intent === "finn-allerede-flyttet" && !/^\d+$/.test(sakId)) {
      setFeil({ type: "felt", tekst: "Skriv inn en saks-ID med bare sifre." });
      return;
    }
    const formData = new FormData(event.currentTarget);
    formData.set("intent", intent);
    formData.set("kandidatId", kandidat.kandidatId);
    formData.set("sakId", sakId);
    setFeil(null);
    setTekniskFeil(null);
    setAktivIntent(intent);
    dataVedInnsending.current = fetcher.data;
    fetcher.submit(formData, { method: "post" });
  }

  const heading =
    visning === "finn"
      ? "Marker som allerede flyttet"
      : visning === "kontroller"
        ? "Kontroller før du oppdaterer"
        : "Saken er oppdatert";
  const feltfeil = feil?.type === "felt" ? feil.tekst : undefined;
  const alertfeil = feil?.type === "alert" ? feil.tekst : undefined;

  return (
    <Modal
      ref={modalRef}
      open
      onClose={onLukk}
      onBeforeClose={() => !sender}
      header={{ heading, closeButton: !sender }}
      width="small"
    >
      <form onSubmit={sendInn}>
        <Modal.Body>
          <VStack gap="space-16">
            <Innsendingsfeil
              svar={tekniskFeil}
              tekster={
                tekniskFeilVedLagring
                  ? INNSENDINGSFEIL.markerAlleredeFlyttet
                  : INNSENDINGSFEIL.hentAlleredeFlyttet
              }
            />
            {visning === "finn" && (
              <>
                <BodyShort size="small" textColor="subtle">
                  Access-sak · PID {kandidat.legacyPid}
                </BodyShort>
                <BodyShort>
                  Koble Access-saken til en sak som allerede finnes i Watson Sak. Du oppretter ikke
                  en ny sak.
                </BodyShort>
                <TextField
                  label="Saks-ID i Watson Sak"
                  name="sakId"
                  value={sakId}
                  onChange={(event) => {
                    setSakId(event.target.value);
                    setFeil(null);
                    setTekniskFeil(null);
                  }}
                  inputMode="numeric"
                  description="Du finner saks-ID øverst på saken i Watson Sak."
                  error={feltfeil}
                  disabled={sender}
                />
                {alertfeil && <Alert variant="error">{alertfeil}</Alert>}
              </>
            )}

            {visning === "kontroller" && forhandsvisning && (
              <>
                <BodyShort>
                  Kontroller at dette er riktig sak. Verdiene nedenfor erstatter «Opprettet» og PID
                  på saken i Watson Sak.
                </BodyShort>
                <VStack gap="space-4">
                  <Heading level="2" size="small">
                    Sak {forhandsvisning.sakId}
                    {forhandsvisning.navn ? ` · ${forhandsvisning.navn}` : ""}
                  </Heading>
                  <BodyShort>
                    Fødsels- eller d-nummer: {formaterFødselsnummer(forhandsvisning.personIdent)}
                  </BodyShort>
                </VStack>
                {alertfeil && <Alert variant="error">{alertfeil}</Alert>}
                <div className="overflow-x-auto">
                  <Table size="small">
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell scope="col">Felt</Table.HeaderCell>
                        <Table.HeaderCell scope="col">Nå i Watson Sak</Table.HeaderCell>
                        <Table.HeaderCell scope="col">Ny verdi fra Access</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      <Table.Row>
                        <Table.HeaderCell scope="row">Opprettet</Table.HeaderCell>
                        <Table.DataCell>{formaterDato(forhandsvisning.opprettet)}</Table.DataCell>
                        <Table.DataCell>
                          {forhandsvisning.nyOpprettet
                            ? formaterDato(forhandsvisning.nyOpprettet)
                            : "Beholdes"}
                        </Table.DataCell>
                      </Table.Row>
                      <Table.Row>
                        <Table.HeaderCell scope="row">PID</Table.HeaderCell>
                        <Table.DataCell>
                          {forhandsvisning.legacyPid ?? "Ikke registrert"}
                        </Table.DataCell>
                        <Table.DataCell>{forhandsvisning.nyLegacyPid}</Table.DataCell>
                      </Table.Row>
                    </Table.Body>
                  </Table>
                </div>
                <BodyShort>
                  Saken i Access merkes som «Allerede flyttet». Andre saksopplysninger og filer
                  endres ikke.
                </BodyShort>
              </>
            )}

            {visning === "suksess" && forhandsvisning && (
              <VStack gap="space-16" align="center" className="py-6 text-center">
                <CheckmarkCircleFillIcon
                  aria-hidden
                  fontSize="3rem"
                  className="text-ax-bg-success-strong"
                />
                <BodyShort>
                  {forhandsvisning.nyOpprettet && (
                    <>«Opprettet» er satt til {formaterDato(forhandsvisning.nyOpprettet)} og </>
                  )}
                  PID er satt til {forhandsvisning.nyLegacyPid} fra Access. Saken er merket som
                  «Allerede flyttet».
                </BodyShort>
              </VStack>
            )}
          </VStack>
        </Modal.Body>
        <Modal.Footer>
          {visning === "finn" && (
            <>
              <Button type="submit" loading={sender} disabled={sender}>
                Finn sak
              </Button>
              <Button type="button" variant="tertiary" onClick={onLukk} disabled={sender}>
                Avbryt
              </Button>
            </>
          )}
          {visning === "kontroller" && (
            <>
              <Button type="submit" loading={sender} disabled={sender}>
                Oppdater og marker som flyttet
              </Button>
              <Button
                type="button"
                variant="tertiary"
                onClick={() => {
                  setFeil(null);
                  setVisning("finn");
                }}
                disabled={sender}
              >
                Tilbake
              </Button>
            </>
          )}
          {visning === "suksess" && (
            <Button type="button" onClick={onLukk}>
              Tilbake til sakslista
            </Button>
          )}
        </Modal.Footer>
      </form>
    </Modal>
  );
}
