import {
  Alert,
  BodyShort,
  Button,
  ExpansionCard,
  HStack,
  Modal,
  Pagination,
  Radio,
  RadioGroup,
  Table,
  Tag,
} from "@navikt/ds-react";
import { useEffect, useState } from "react";
import { useFetcher, useSearchParams } from "react-router";
import {
  erTekniskFeilSvar,
  Innsendingsfeil,
  type TekniskFeil,
} from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { formaterFødselsnummer } from "~/utils/string-utils";
import type { SkalIkkeFlyttesActionSvar } from "./MigreringSide.server";
import {
  IKKE_FLYTTES_BEGRUNNELSER,
  ikkeFlyttesBegrunnelseEtikett,
  MIGRERING_SIDESTORRELSE,
  type IkkeFlyttesBegrunnelse,
  type MigreringKandidat,
  type MigreringSide,
} from "./types";

type Svar = SkalIkkeFlyttesActionSvar | TekniskFeil;

const FEILTEKST: Record<404 | 409 | "feil" | 400, string> = {
  400: "Saken kunne ikke identifiseres. Last siden på nytt.",
  404: "Du har ikke tilgang til saken, eller den finnes ikke lenger.",
  409: "Saken er allerede påbegynt, flyttet eller markert. Last siden på nytt.",
  feil: "Noe gikk galt. Prøv igjen.",
};

/** Dialog der brukeren velger en fast begrunnelse før saken markeres som «Skal ikke flyttes». */
export function SkalIkkeFlyttesModal({
  kandidat,
  onLukk,
  onFullført,
}: {
  kandidat: MigreringKandidat;
  onLukk: () => void;
  onFullført: (melding: string) => void;
}) {
  const fetcher = useFetcher<Svar>();
  const [begrunnelse, setBegrunnelse] = useState<IkkeFlyttesBegrunnelse | "">("");
  const [visValideringsfeil, setVisValideringsfeil] = useState(false);
  const sender = fetcher.state !== "idle";
  const svar = fetcher.data;

  useEffect(() => {
    if (fetcher.state === "idle" && svar && "intent" in svar && svar.ok) {
      onFullført(`PID ${kandidat.legacyPid} er markert som «Skal ikke flyttes».`);
    }
  }, [fetcher.state, svar, onFullført, kandidat.legacyPid]);

  const feltFeil =
    visValideringsfeil && !begrunnelse
      ? "Du må velge en begrunnelse"
      : svar && "intent" in svar && !svar.ok && svar.status === 400
        ? svar.feltFeil
        : undefined;

  return (
    <Modal
      open
      onClose={onLukk}
      header={{ heading: `Skal ikke flyttes – PID ${kandidat.legacyPid}` }}
      width="small"
    >
      <fetcher.Form
        method="post"
        onSubmit={(event) => {
          if (!begrunnelse) {
            event.preventDefault();
            setVisValideringsfeil(true);
          }
        }}
      >
        <Modal.Body>
          <input type="hidden" name="intent" value="skal-ikke-flyttes" />
          <input type="hidden" name="kandidatId" value={kandidat.kandidatId} />
          <RadioGroup
            legend="Hvorfor skal saken ikke flyttes?"
            name="begrunnelse"
            value={begrunnelse}
            onChange={(verdi: IkkeFlyttesBegrunnelse) => setBegrunnelse(verdi)}
            error={feltFeil}
          >
            {IKKE_FLYTTES_BEGRUNNELSER.map((b) => (
              <Radio key={b} value={b}>
                {ikkeFlyttesBegrunnelseEtikett[b]}
              </Radio>
            ))}
          </RadioGroup>
          <BodyShort size="small" textColor="subtle" className="mt-4">
            Saken flyttes ned i «Skal ikke flyttes». Du kan angre senere.
          </BodyShort>
          {svar && "intent" in svar && !svar.ok && svar.status !== 400 && (
            <Alert variant="error" size="small" className="mt-4">
              {FEILTEKST[svar.status]}
            </Alert>
          )}
          {erTekniskFeilSvar(svar) && (
            <Innsendingsfeil svar={svar} tekster={INNSENDINGSFEIL.skalIkkeFlyttes} />
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button type="submit" loading={sender}>
            Bekreft
          </Button>
          <Button type="button" variant="tertiary" onClick={onLukk}>
            Avbryt
          </Button>
        </Modal.Footer>
      </fetcher.Form>
    </Modal>
  );
}

/** Sammenfoldet tabell med saker som er markert «Skal ikke flyttes», med begrunnelse og angreknapp. */
export function IkkeFlyttesTabell({
  side,
  erLeder,
  onAngret,
}: {
  side: MigreringSide;
  erLeder: boolean;
  onAngret: (melding: string) => void;
}) {
  if (side.totalAntall === 0) return null;
  return (
    <ExpansionCard aria-label="Saker som ikke skal flyttes" size="small">
      <ExpansionCard.Header>
        <ExpansionCard.Title as="h2" size="small">
          Skal ikke flyttes ({side.totalAntall})
        </ExpansionCard.Title>
        <ExpansionCard.Description>
          {erLeder
            ? "Saker du eller dine ansatte har markert som «Skal ikke flyttes»."
            : "Saker du har markert som «Skal ikke flyttes»."}
        </ExpansionCard.Description>
      </ExpansionCard.Header>
      <ExpansionCard.Content>
        <div className="overflow-x-auto">
          <Table size="small">
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell scope="col">PID</Table.HeaderCell>
                <Table.HeaderCell scope="col">Fødsels- eller d-nummer</Table.HeaderCell>
                <Table.HeaderCell scope="col">Begrunnelse</Table.HeaderCell>
                {erLeder && <Table.HeaderCell scope="col">Saksbehandler</Table.HeaderCell>}
                <Table.HeaderCell scope="col">
                  <span className="sr-only">Handling</span>
                </Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {side.kandidater.map((k) => (
                <Table.Row key={k.kandidatId}>
                  <Table.DataCell>{k.legacyPid}</Table.DataCell>
                  <Table.DataCell>
                    {k.ansvar.type === "BEKREFTET" && k.personIdent
                      ? formaterFødselsnummer(k.personIdent)
                      : "–"}
                  </Table.DataCell>
                  <Table.DataCell>
                    {k.ikkeFlyttes ? (
                      <Tag variant="moderate" data-color="neutral" size="small">
                        {ikkeFlyttesBegrunnelseEtikett[k.ikkeFlyttes.begrunnelse]}
                      </Tag>
                    ) : (
                      "–"
                    )}
                  </Table.DataCell>
                  {erLeder && (
                    <Table.DataCell>{k.ansvarligNavn ?? k.ansvar.navIdent ?? "–"}</Table.DataCell>
                  )}
                  <Table.DataCell>
                    <AngreKnapp kandidat={k} onAngret={onAngret} />
                  </Table.DataCell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
        <IkkeFlyttesSidevelger side={side} />
      </ExpansionCard.Content>
    </ExpansionCard>
  );
}

function AngreKnapp({
  kandidat,
  onAngret,
}: {
  kandidat: MigreringKandidat;
  onAngret: (melding: string) => void;
}) {
  const fetcher = useFetcher<Svar>();
  const svar = fetcher.data;

  useEffect(() => {
    if (fetcher.state === "idle" && svar && "intent" in svar && svar.ok) {
      onAngret(`PID ${kandidat.legacyPid} er flyttet tilbake til listen.`);
    }
  }, [fetcher.state, svar, onAngret, kandidat.legacyPid]);

  return (
    <fetcher.Form method="post">
      <input type="hidden" name="intent" value="angre-skal-ikke-flyttes" />
      <input type="hidden" name="kandidatId" value={kandidat.kandidatId} />
      <Button
        type="submit"
        variant="secondary"
        size="small"
        loading={fetcher.state !== "idle"}
        aria-label={`Angre «Skal ikke flyttes» for PID ${kandidat.legacyPid}`}
      >
        Angre
      </Button>
      {svar && "intent" in svar && !svar.ok && (
        <BodyShort size="small" className="mt-1 text-ax-text-danger" role="alert">
          {FEILTEKST[svar.status]}
        </BodyShort>
      )}
      {erTekniskFeilSvar(svar) && (
        <Innsendingsfeil svar={svar} tekster={INNSENDINGSFEIL.angreSkalIkkeFlyttes} />
      )}
    </fetcher.Form>
  );
}

function IkkeFlyttesSidevelger({ side }: { side: MigreringSide }) {
  const [searchParams, setSearchParams] = useSearchParams();
  if (side.totalSider <= 1) return null;
  const fra = (side.side - 1) * MIGRERING_SIDESTORRELSE + 1;
  const til = fra + side.kandidater.length - 1;
  return (
    <HStack justify="space-between" align="center" gap="space-16" wrap className="mt-4">
      <BodyShort size="small" textColor="subtle">
        Viser {fra}–{til} av {side.totalAntall}
      </BodyShort>
      <Pagination
        page={side.side}
        count={side.totalSider}
        size="small"
        onPageChange={(ny) => {
          const neste = new URLSearchParams(searchParams);
          if (ny <= 1) neste.delete("ikkeFlyttesSide");
          else neste.set("ikkeFlyttesSide", String(ny));
          setSearchParams(neste, { preventScrollReset: true });
        }}
      />
    </HStack>
  );
}
