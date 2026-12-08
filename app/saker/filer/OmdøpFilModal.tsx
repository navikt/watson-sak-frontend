import { PencilIcon } from "@navikt/aksel-icons";
import { Alert, Button, Modal, VStack } from "@navikt/ds-react";
import { useEffect, useRef, useState } from "react";
import { useFetcher } from "react-router";
import { sporHendelse } from "~/analytics/analytics";
import { TekstfeltMedTeller } from "~/komponenter/TekstfeltMedTeller";
import { erTekniskFeilSvar, Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { RouteConfig } from "~/routeConfig";
import { FILNAVN_MAKS_LENGDE, filnavnSchema, splittFilnavn } from "./filnavn-utils";

interface OmdøpFilModalProps {
  filId: string;
  filnavn: string;
  sakId: string;
  åpen: boolean;
  onClose: () => void;
}

export function OmdøpFilModal({ filId, filnavn, sakId, åpen, onClose }: OmdøpFilModalProps) {
  const fetcher = useFetcher<{
    ok: boolean;
    melding?: string;
    teknisk?: boolean;
    feilId?: string;
  }>();
  const { navn: opprinneligNavn, endelse } = splittFilnavn(filnavn);
  const [navn, setNavn] = useState(opprinneligNavn);
  const [valideringsfeil, setValideringsfeil] = useState<string>();
  const [serverfeil, setServerfeil] = useState<string>();
  const submitPågår = useRef(false);
  const lagrer = fetcher.state !== "idle";
  const url = RouteConfig.API.SAK_FIL.replace(":sakId", sakId).replace(":filId", filId);

  useEffect(() => {
    if (!åpen) return;
    setNavn(opprinneligNavn);
    setValideringsfeil(undefined);
    setServerfeil(undefined);
  }, [åpen, opprinneligNavn]);

  useEffect(() => {
    if (!submitPågår.current || fetcher.state !== "idle") return;
    submitPågår.current = false;
    if (fetcher.data?.ok) {
      onClose();
    } else if (erTekniskFeilSvar(fetcher.data)) {
      setServerfeil(undefined);
    } else {
      setServerfeil(fetcher.data?.melding ?? "Kunne ikke endre filnavnet");
    }
  }, [fetcher.data, fetcher.state, onClose]);

  function lagre(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const resultat = filnavnSchema.safeParse(navn);
    if (!resultat.success) {
      setValideringsfeil(resultat.error.issues[0]?.message);
      return;
    }

    setValideringsfeil(undefined);
    setServerfeil(undefined);
    submitPågår.current = true;
    sporHendelse("vedlegg omdøpt");
    fetcher.submit(
      { navn: resultat.data },
      { method: "patch", action: url, encType: "application/json" },
    );
  }

  return (
    <Modal
      open={åpen}
      onClose={onClose}
      onBeforeClose={() => !lagrer}
      header={{
        heading: "Endre navn på vedlegg",
        icon: <PencilIcon aria-hidden />,
        closeButton: !lagrer,
      }}
      width="small"
    >
      <form onSubmit={lagre}>
        <Modal.Body>
          <VStack gap="space-16">
            <Innsendingsfeil svar={fetcher.data} tekster={INNSENDINGSFEIL.endreFilnavn} />
            {serverfeil && (
              <Alert variant="error" size="small">
                {serverfeil}
              </Alert>
            )}
            <TekstfeltMedTeller
              label="Filnavn"
              description={
                endelse ? `Filendelsen ${endelse} beholdes.` : "Filen har ingen filendelse."
              }
              value={navn}
              onChange={(event) => setNavn(event.target.value)}
              error={valideringsfeil}
              maxLength={FILNAVN_MAKS_LENGDE}
              autoComplete="off"
            />
          </VStack>
        </Modal.Body>
        <Modal.Footer>
          <Button type="submit" loading={lagrer}>
            Lagre navn
          </Button>
          <Button type="button" variant="secondary" onClick={onClose} disabled={lagrer}>
            Avbryt
          </Button>
        </Modal.Footer>
      </form>
    </Modal>
  );
}
