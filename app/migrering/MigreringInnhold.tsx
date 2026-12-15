import { ChevronDownIcon, ChevronUpIcon, InboxDownIcon } from "@navikt/aksel-icons";
import {
  ActionMenu,
  Alert,
  BodyShort,
  Box,
  Button,
  Chips,
  Heading,
  HStack,
  Modal,
  Pagination,
  Select,
  UNSAFE_Combobox,
  Table,
  Tag,
  VStack,
} from "@navikt/ds-react";
import { Fragment, useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { Form, Link, useFetcher, useSearchParams } from "react-router";
import { ResponsivtSidepanel } from "~/layout/ResponsivtSidepanel";
import { RouteConfig } from "~/routeConfig";
import { getSaksreferanse } from "~/saker/id";
import { formaterFødselsnummer } from "~/utils/string-utils";
import { sporHendelse } from "~/analytics/analytics";
import { erTekniskFeilSvar, Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import type { TildelingsSvar } from "./MigreringSide.server";
import { AlleredeFlyttetModal } from "./AlleredeFlyttetModal";
import { IkkeFlyttesTabell, SkalIkkeFlyttesModal } from "./SkalIkkeFlyttes";
import {
  hentMigreringsstatus,
  MIGRERING_SIDESTORRELSE,
  MIGRERINGSSTATUSER,
  statusEtikett,
  type MigreringKandidat,
  type MigreringLister,
  type MigreringMottakere,
  type Migreringsstatus,
  type MigreringSide,
} from "./types";

const STATUSFARGE: Record<Migreringsstatus, "neutral" | "warning" | "success"> = {
  IKKE_PABEGYNT: "neutral",
  UNDER_MIGRERING: "warning",
  FULLSTENDIG: "success",
  SKAL_IKKE_FLYTTES: "neutral",
};

/** Hele raden er klikkbar. Lenken eller knappen i raden gjør jobben, så tastatur og skjermleser fungerer. */
function formaterAccessDato(iso: string | null | undefined) {
  const treff = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return treff ? `${treff[3]}.${treff[2]}.${treff[1]}` : (iso ?? "–");
}

/**
 * Backend legger lederens egne saker først. Hver gruppe får sin egen radgruppe (`tbody`), slik at overskriften
 * «Dine saker» eller «Andre saker» bare omfatter radene under seg i tabellsemantikken. Andre enn ledere får én gruppe uten overskrift.
 */
function delIGrupper(kandidater: MigreringKandidat[], egenNavIdent: string | undefined) {
  if (!egenNavIdent) return [{ overskrift: null, kandidater }];
  const egne = kandidater.filter((k) => k.ansvar.navIdent === egenNavIdent);
  const andres = kandidater.filter((k) => k.ansvar.navIdent !== egenNavIdent);
  return [
    ...(egne.length > 0 ? [{ overskrift: "Dine saker", kandidater: egne }] : []),
    ...(andres.length > 0 ? [{ overskrift: "Andre saker", kandidater: andres }] : []),
  ];
}

function klikkRad(event: MouseEvent<HTMLTableRowElement>) {
  // React sender klikk fra portaler (ActionMenu, Modal) videre til raden selv om elementet ligger utenfor den i DOM-en.
  if (!event.currentTarget.contains(event.target as Node)) return;
  if ((event.target as HTMLElement).closest("a, button, input, select")) return;
  event.currentTarget
    .querySelector<HTMLElement>("a[href], button[type='submit'], button[data-rad-handling]")
    ?.click();
}

export function MigreringInnhold({ lister }: { lister: MigreringLister }) {
  const { erLeder } = lister;
  // Annonseres for skjermleser når en sak flyttes mellom tabellene.
  const [kunngjøring, setKunngjøring] = useState("");

  return (
    <div className="mt-4 mb-8 flex flex-col gap-6">
      <Heading level="1" size="large">
        <HStack gap="space-8" align="center" as="span">
          <InboxDownIcon aria-hidden />
          Flytt fra Access
        </HStack>
      </Heading>
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-8">
        <ResponsivtSidepanel
          tittel="Filtrer saker"
          knappetekst="Filtre"
          antallAktive={
            lister.filter.status.length +
            (erLeder && lister.filter.enhet ? 1 : 0) +
            (erLeder && lister.filter.ansvarlig ? 1 : 0)
          }
          role="group"
          aria-label="Filtrer saker"
          className="xl:order-last xl:w-[280px] xl:shrink-0"
        >
          <Filterpanel lister={lister} />
        </ResponsivtSidepanel>
        <div className="flex min-w-0 flex-1 flex-col gap-6 xl:order-first">
          {lister.utilgjengelig && (
            <Alert variant="warning" size="small">
              Vi fikk ikke hentet hele listen. Det kan mangle saker. Prøv igjen om litt.
            </Alert>
          )}
          <Box background="info-soft" borderRadius="8" padding="space-16">
            <VStack gap="space-4">
              <Heading level="2" size="xsmall">
                Flytt saker fra Access til Watson Sak
              </Heading>
              <BodyShort size="small">
                Opprett sak for hver person, og flytt over alle filer fra S: og all informasjon fra
                Access.{" "}
                {erLeder
                  ? "Som leder kan du filtrere på avdeling, saksbehandler og status – og tildele saker til andre."
                  : "Her ser du dine egne saker."}
              </BodyShort>
            </VStack>
          </Box>
          <Kandidatliste
            side={lister.liste}
            erLeder={erLeder}
            egenNavIdent={lister.egenNavIdent}
            mottakerValg={lister.mottakerValg}
            onKunngjør={setKunngjøring}
          />
          <IkkeFlyttesTabell
            side={lister.skalIkkeFlyttes}
            erLeder={erLeder}
            onAngret={setKunngjøring}
          />
          <div role="status" aria-live="polite" className="sr-only">
            {kunngjøring}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusTag({
  kandidat,
}: {
  kandidat: Pick<MigreringKandidat, "migreringsstatus" | "fullfortType">;
}) {
  const status = kandidat.fullfortType ? "FULLSTENDIG" : hentMigreringsstatus(kandidat);
  const etikett =
    kandidat.fullfortType === "ALLEREDE_FLYTTET" ? "Allerede flyttet" : statusEtikett[status];
  return (
    <Tag variant="moderate" data-color={STATUSFARGE[status]} size="small">
      {etikett}
    </Tag>
  );
}

function Kandidatliste({
  side,
  erLeder,
  egenNavIdent,
  mottakerValg,
  onKunngjør,
}: {
  side: MigreringSide;
  erLeder: boolean;
  egenNavIdent?: string;
  mottakerValg: MigreringMottakere;
  onKunngjør: (melding: string) => void;
}) {
  const [endrer, setEndrer] = useState<MigreringKandidat | null>(null);
  const [skalIkkeFlyttes, setSkalIkkeFlyttes] = useState<MigreringKandidat | null>(null);
  const lukkSkalIkkeFlyttes = useCallback(() => setSkalIkkeFlyttes(null), []);
  const skalIkkeFlyttesFullført = useCallback(
    (melding: string) => {
      setSkalIkkeFlyttes(null);
      onKunngjør(melding);
    },
    [onKunngjør],
  );
  const [markerAlleredeFlyttet, setMarkerAlleredeFlyttet] = useState<MigreringKandidat | null>(
    null,
  );

  return (
    <>
      <div className="overflow-x-auto">
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell scope="col">PID</Table.HeaderCell>
              <Table.HeaderCell scope="col">Fødsels- eller d-nummer</Table.HeaderCell>
              <Table.HeaderCell scope="col">Opprettet i Access</Table.HeaderCell>
              <Table.HeaderCell scope="col">Status</Table.HeaderCell>
              {erLeder && <Table.HeaderCell scope="col">Saksbehandler</Table.HeaderCell>}
              <Table.HeaderCell scope="col">
                <span className="sr-only">Handling</span>
              </Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          {delIGrupper(side.kandidater, erLeder ? egenNavIdent : undefined).map((gruppe) => (
            <Table.Body key={gruppe.overskrift ?? "alle"}>
              {gruppe.overskrift && (
                <Table.Row>
                  <Table.HeaderCell scope="rowgroup" colSpan={6} className="bg-ax-bg-neutral-soft">
                    {gruppe.overskrift}
                  </Table.HeaderCell>
                </Table.Row>
              )}
              {gruppe.kandidater.map((k) => (
                <Fragment key={`${k.kilde}:${k.legacyPid}`}>
                  <Table.Row
                    onClick={klikkRad}
                    className="cursor-pointer hover:bg-ax-bg-neutral-soft"
                  >
                    <Table.DataCell>
                      <KandidatLenke
                        kandidat={k}
                        erEgen={!erLeder || k.ansvar.navIdent === egenNavIdent}
                      />
                    </Table.DataCell>
                    <Table.DataCell>
                      {k.ansvar.type === "BEKREFTET" && k.personIdent
                        ? formaterFødselsnummer(k.personIdent)
                        : "–"}
                    </Table.DataCell>
                    <Table.DataCell>{formaterAccessDato(k.referansedato)}</Table.DataCell>
                    <Table.DataCell>
                      <StatusTag kandidat={k} />
                    </Table.DataCell>
                    {erLeder && (
                      <Table.DataCell>{k.ansvarligNavn ?? k.ansvar.navIdent ?? "–"}</Table.DataCell>
                    )}
                    <Table.DataCell align="right">
                      {hentMigreringsstatus(k) === "IKKE_PABEGYNT" && (
                        <Radhandlinger
                          kandidat={k}
                          somMeny={erLeder}
                          kanEndreTildeling={
                            erLeder &&
                            mottakerValg.mottakere.some((a) => a.navIdent !== k.ansvar.navIdent)
                          }
                          onAlleredeFlyttet={() => setMarkerAlleredeFlyttet(k)}
                          onSkalIkkeFlyttes={() => setSkalIkkeFlyttes(k)}
                          onEndreTildeling={() => setEndrer(k)}
                        />
                      )}
                    </Table.DataCell>
                  </Table.Row>
                </Fragment>
              ))}
            </Table.Body>
          ))}
        </Table>
      </div>
      {side.totalAntall === 0 && (
        <BodyShort size="small" textColor="subtle">
          Ingen saker å vise.
        </BodyShort>
      )}
      <Sidevelger side={side} />
      {endrer && (
        <EndreTildelingModal
          kandidat={endrer}
          mottakerValg={mottakerValg}
          egenNavIdent={egenNavIdent}
          onLukk={() => setEndrer(null)}
        />
      )}
      {skalIkkeFlyttes && (
        <SkalIkkeFlyttesModal
          kandidat={skalIkkeFlyttes}
          onLukk={lukkSkalIkkeFlyttes}
          onFullført={skalIkkeFlyttesFullført}
        />
      )}
      {markerAlleredeFlyttet && (
        <AlleredeFlyttetModal
          kandidat={markerAlleredeFlyttet}
          onLukk={() => setMarkerAlleredeFlyttet(null)}
        />
      )}
    </>
  );
}

/**
 * Handlingene på en sak som ikke er startet. Ledere har opptil tre handlinger og får dem samlet i en meny
 * bak «Handlinger». Saksbehandlere har to og får dem som knapper. Menyknappen har ikke `data-rad-handling`, så et klikk
 * i raden starter flyttingen i stedet for å åpne menyen.
 */
function Radhandlinger({
  kandidat: k,
  somMeny,
  kanEndreTildeling,
  onAlleredeFlyttet,
  onSkalIkkeFlyttes,
  onEndreTildeling,
}: {
  kandidat: MigreringKandidat;
  somMeny: boolean;
  kanEndreTildeling: boolean;
  onAlleredeFlyttet: () => void;
  onSkalIkkeFlyttes: () => void;
  onEndreTildeling: () => void;
}) {
  const [menyÅpen, setMenyÅpen] = useState(false);
  if (somMeny) {
    const Chevron = menyÅpen ? ChevronUpIcon : ChevronDownIcon;
    return (
      <ActionMenu open={menyÅpen} onOpenChange={setMenyÅpen}>
        <ActionMenu.Trigger>
          <Button
            type="button"
            variant="secondary"
            size="small"
            icon={<Chevron aria-hidden />}
            iconPosition="right"
            aria-label={`Handlinger for PID ${k.legacyPid}`}
          >
            Handlinger
          </Button>
        </ActionMenu.Trigger>
        <ActionMenu.Content align="end">
          <ActionMenu.Item onSelect={onAlleredeFlyttet}>Allerede flyttet</ActionMenu.Item>
          <ActionMenu.Item onSelect={onSkalIkkeFlyttes}>Skal ikke flyttes</ActionMenu.Item>
          {kanEndreTildeling && (
            <ActionMenu.Item onSelect={onEndreTildeling}>Endre tildeling</ActionMenu.Item>
          )}
        </ActionMenu.Content>
      </ActionMenu>
    );
  }
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button
        type="button"
        data-rad-handling
        variant="secondary"
        size="small"
        aria-label={`Marker PID ${k.legacyPid} som allerede flyttet`}
        onClick={onAlleredeFlyttet}
      >
        Allerede flyttet
      </Button>
      <Button
        type="button"
        data-rad-handling
        variant="secondary"
        size="small"
        aria-label={`Marker PID ${k.legacyPid} som skal ikke flyttes`}
        onClick={onSkalIkkeFlyttes}
      >
        Skal ikke flyttes
      </Button>
    </div>
  );
}

/** PID er inngangen til raden: åpner saken hvis den finnes, ellers starter flyttingen. */
function KandidatLenke({ kandidat: k, erEgen }: { kandidat: MigreringKandidat; erEgen: boolean }) {
  if (k.alleredeMigrertTilKontrollsakId) {
    return (
      <Link
        className="text-ax-text-neutral no-underline hover:underline"
        to={RouteConfig.SAKER_DETALJ.replace(
          ":sakId",
          getSaksreferanse(k.alleredeMigrertTilKontrollsakId),
        )}
      >
        {k.legacyPid}
      </Link>
    );
  }
  // Lederen ser personident på ansattes saker, men bare den ansvarlige kan starte flyttingen.
  if (!erEgen || k.ansvar.type !== "BEKREFTET" || !k.personIdent) {
    return <span>{k.legacyPid}</span>;
  }
  return (
    <Form
      method="post"
      action={RouteConfig.API.FORHÅNDSUTFYLL_REGISTRER_SAK}
      onSubmit={() => sporHendelse("migrering opprett sak klikket", { kategori: k.kategori })}
    >
      <input type="hidden" name="legacyPid" value={k.legacyPid} />
      <input type="hidden" name="legacyKilde" value={k.legacyKilde} />
      <input type="hidden" name="fnr" value={k.personIdent} />
      <button
        type="submit"
        className="cursor-pointer border-0 bg-transparent p-0 text-inherit hover:underline"
        aria-label={`Flytt sak med PID ${k.legacyPid} fra Access`}
      >
        {k.legacyPid}
      </button>
    </Form>
  );
}

/** Saksbehandlere uten enhet, eller i en enhet som ikke er i enhetslisten, må også kunne velges. */
const ANNEN_ENHET = "__annen";

/**
 * Lederen velger enhet og søker i saksbehandlerne i den enheten. Mottakeren kan tilhøre hvilken som helst enhet,
 * også en annen enn lederens. Backend validerer mottakeren, så valget her er bare en hjelp til å finne riktig person.
 */
function EndreTildelingModal({
  kandidat,
  mottakerValg,
  egenNavIdent,
  onLukk,
}: {
  kandidat: MigreringKandidat;
  mottakerValg: MigreringMottakere;
  egenNavIdent?: string;
  onLukk: () => void;
}) {
  const fetcher = useFetcher<TildelingsSvar>();
  const ref = useRef<HTMLDialogElement>(null);
  const kjenteEnheter = new Set(mottakerValg.enheter.map((e) => e.id));
  // Lederens egen enhet er forhåndsvalgt, siden de fleste flyttinger skjer innad. Enheten hentes fra lederens egen
  // oppføring i mottakerlisten, slik at den matcher enhetene i listen (overenhet, ikke NOM-underenhet).
  const egenEnhetId = mottakerValg.mottakere.find((m) => m.navIdent === egenNavIdent)?.enhetId;
  const [enhetId, setEnhetId] = useState(
    egenEnhetId && kjenteEnheter.has(egenEnhetId) ? egenEnhetId : "",
  );
  const [navIdent, setNavIdent] = useState("");
  const harMottakerUtenKjentEnhet = mottakerValg.mottakere.some(
    (a) => !a.enhetId || !kjenteEnheter.has(a.enhetId),
  );
  const valg = mottakerValg.mottakere
    .filter(
      (a) =>
        a.navIdent !== kandidat.ansvar.navIdent &&
        (enhetId === ANNEN_ENHET
          ? !a.enhetId || !kjenteEnheter.has(a.enhetId)
          : a.enhetId === enhetId),
    )
    .map((a) => ({ label: `${a.navn} (${a.navIdent})`, value: a.navIdent }));
  const valgt = valg.filter((v) => v.value === navIdent);
  const sender = fetcher.state !== "idle";

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data?.ok) onLukk();
  }, [fetcher.state, fetcher.data, onLukk]);

  return (
    <Modal
      ref={ref}
      open
      onClose={onLukk}
      header={{ heading: `Endre tildeling for PID ${kandidat.legacyPid}` }}
      width="small"
    >
      <fetcher.Form method="post">
        <Modal.Body>
          <VStack gap="space-16">
            <input type="hidden" name="kandidatId" value={kandidat.kandidatId} />
            <Select
              label="Enhet"
              value={enhetId}
              onChange={(e) => {
                setEnhetId(e.target.value);
                setNavIdent("");
              }}
            >
              <option value="" disabled>
                Velg enhet
              </option>
              {mottakerValg.enheter.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.navn}
                </option>
              ))}
              {harMottakerUtenKjentEnhet && <option value={ANNEN_ENHET}>Annen enhet</option>}
            </Select>
            <input type="hidden" name="navIdent" value={navIdent} />
            <UNSAFE_Combobox
              key={enhetId}
              label="Ny saksbehandler"
              placeholder={enhetId ? "Søk etter saksbehandler" : "Velg enhet først"}
              options={valg}
              selectedOptions={valgt}
              onToggleSelected={(verdi, erValgt) => setNavIdent(erValgt ? verdi : "")}
              disabled={!enhetId}
            />
            {erTekniskFeilSvar(fetcher.data) ? (
              <Innsendingsfeil svar={fetcher.data} tekster={INNSENDINGSFEIL.tildelMigrering} />
            ) : (
              fetcher.data &&
              !fetcher.data.ok && (
                <Alert variant="error" size="small">
                  {fetcher.data.feil}
                </Alert>
              )
            )}
          </VStack>
        </Modal.Body>
        <Modal.Footer>
          <Button type="submit" loading={sender} disabled={!navIdent}>
            Lagre
          </Button>
          <Button type="button" variant="tertiary" onClick={onLukk}>
            Avbryt
          </Button>
        </Modal.Footer>
      </fetcher.Form>
    </Modal>
  );
}

function Filterpanel({ lister }: { lister: MigreringLister }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { filter, erLeder, ansatteValg } = lister;

  function oppdater(endre: (neste: URLSearchParams) => void) {
    const neste = new URLSearchParams(searchParams);
    endre(neste);
    // Nytt filter gir nytt antall sider, så listen starter på side 1.
    neste.delete("side");
    setSearchParams(neste, { preventScrollReset: true });
  }

  function settVerdi(navn: string, verdi: string) {
    oppdater((neste) => (verdi ? neste.set(navn, verdi) : neste.delete(navn)));
  }

  function veksleStatus(status: Migreringsstatus) {
    oppdater((neste) => {
      const valgt = new Set(filter.status);
      if (valgt.has(status)) valgt.delete(status);
      else valgt.add(status);
      neste.delete("status");
      for (const s of MIGRERINGSSTATUSER) if (valgt.has(s)) neste.append("status", s);
    });
  }

  const enheter = [
    ...new Map(ansatteValg.map((a) => [a.enhetId, a.enhetNavn ?? a.enhetId])).entries(),
  ];
  const saksbehandlere = ansatteValg.filter((a) => !filter.enhet || a.enhetId === filter.enhet);

  return (
    <VStack gap="space-16" align="stretch">
      {erLeder && (
        <>
          <Select
            label="Avdeling"
            size="small"
            value={filter.enhet ?? ""}
            onChange={(event) => settVerdi("enhet", event.target.value)}
          >
            <option value="">Alle</option>
            {enheter.map(([id, navn]) => (
              <option key={id} value={id}>
                {navn}
              </option>
            ))}
          </Select>
          <Select
            label="Saksbehandler"
            size="small"
            value={filter.ansvarlig ?? ""}
            onChange={(event) => settVerdi("ansvarlig", event.target.value)}
          >
            <option value="">Alle</option>
            {saksbehandlere.map((a) => (
              <option key={a.navIdent} value={a.navIdent}>
                {a.navn}
              </option>
            ))}
          </Select>
        </>
      )}
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-2 text-sm font-semibold">Status</legend>
        <Chips>
          {MIGRERINGSSTATUSER.map((status) => (
            <Chips.Toggle
              key={status}
              selected={filter.status.includes(status)}
              onClick={() => veksleStatus(status)}
            >
              {statusEtikett[status]}
            </Chips.Toggle>
          ))}
        </Chips>
      </fieldset>
    </VStack>
  );
}

/**
 * Sidenavigasjon med Aksel sin `Pagination`. Sidenummeret ligger i URL-en, så en side kan
 * lenkes til og lastes på nytt.
 */
function Sidevelger({ side }: { side: MigreringSide }) {
  const [searchParams, setSearchParams] = useSearchParams();
  if (side.totalAntall === 0) return null;

  const fra = (side.side - 1) * MIGRERING_SIDESTORRELSE + 1;
  const til = fra + side.kandidater.length - 1;

  function gåTilSide(ny: number) {
    const neste = new URLSearchParams(searchParams);
    if (ny <= 1) {
      neste.delete("side");
    } else {
      neste.set("side", String(ny));
    }
    setSearchParams(neste, { preventScrollReset: true });
  }

  return (
    <HStack justify="space-between" align="center" gap="space-16" wrap>
      <BodyShort size="small" textColor="subtle">
        Viser {fra}–{til} av {side.totalAntall}
      </BodyShort>
      {side.totalSider > 1 && (
        <Pagination
          page={side.side}
          onPageChange={gåTilSide}
          count={side.totalSider}
          size="small"
        />
      )}
    </HStack>
  );
}
