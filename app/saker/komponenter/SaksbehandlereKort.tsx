import { PersonPencilIcon, PersonPlusIcon, XMarkIcon } from "@navikt/aksel-icons";
import {
  Alert,
  BodyShort,
  Box,
  Button,
  Detail,
  Heading,
  HStack,
  Tooltip,
  VStack,
} from "@navikt/ds-react";
import { useState } from "react";
import { useFetcher } from "react-router";
import { useInnloggetBruker } from "~/auth/innlogget-bruker";
import { Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { finnEnhetsnavn } from "~/kodeverk/enheter";
import { useKodeverk } from "~/kodeverk/useKodeverk";
import { AvkortetTag } from "~/komponenter/AvkortetTag";
import type { OpprettetJournalpost } from "~/saker/arkiv/typer";
import { RouteConfig } from "~/routeConfig";
import { getSaksreferanse } from "~/saker/id";
import { kanFordeleSak, kanOverføreTil, kanTildeleTil } from "~/saker/ledertilgang";
import { getSaksenhet } from "~/saker/selectors";
import { hentStegbaserteSaksregler } from "~/saker/stegregler";
import type {
  KontrollsakResponse,
  KontrollsakSaksbehandler,
  RegistrertHenleggelsesnotat,
  TillatteHandlingerResponse,
} from "~/saker/types.backend";
import { DelTilgangModal } from "~/saker/handlinger/DelTilgangModal";
import { hentHandlinger } from "~/saker/handlinger/saksflyt/saksflyt";
import { SaksflytModal, type SaksflytStart } from "~/saker/handlinger/saksflyt/SaksflytModal";
import { OverforAnsvarligModal } from "~/saker/handlinger/OverforAnsvarligModal";
import { SendTilAnnenEnhetModal } from "~/saker/handlinger/SendTilAnnenEnhetModal";
import { TildelSaksbehandlerModal } from "~/saker/handlinger/TildelSaksbehandlerModal";
import {
  formaterSteg,
  hentSluttresultatDetaljer,
  hentStatusTag,
  STEG_FARGE,
} from "~/saker/visning";
import { ResponsivEndreKnapp } from "./ResponsivEndreKnapp";

interface SaksbehandlereKortProps {
  sak: KontrollsakResponse;
  saksbehandlerDetaljer: KontrollsakSaksbehandler[];
  ansvarligSaksbehandler: KontrollsakSaksbehandler | null;
  erEier: boolean;
  kanTildeleSak?: boolean;
  tillatteHandlinger?: TillatteHandlingerResponse;
  /** Notater som ble registrert da saken ble henlagt. */
  registrerteNotater?: readonly RegistrertHenleggelsesnotat[];
  /** Kalles for hvert notat som journalføres ved henleggelse. */
  onNotatJournalført?: (journalpost: OpprettetJournalpost) => void;
}

function hentInitialer(navn: string) {
  return navn
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((del) => del[0]?.toUpperCase() ?? "")
    .join("");
}

function hentFetcherFeil(fetcher: { state: string; data?: { ok?: boolean; feil?: unknown } }) {
  return fetcher.state === "idle" &&
    fetcher.data?.ok === false &&
    typeof fetcher.data.feil === "string"
    ? fetcher.data.feil
    : null;
}

function SaksbehandlerRad({
  saksbehandler,
  handling,
}: {
  saksbehandler: KontrollsakSaksbehandler;
  handling?: React.ReactNode;
}) {
  return (
    <HStack justify="space-between" align="center" gap="space-4">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-ax-bg-accent-moderate font-semibold text-ax-text-accent">
          {hentInitialer(saksbehandler.navn)}
        </div>
        <BodyShort weight="semibold" size="small">
          {saksbehandler.navn}
        </BodyShort>
      </div>
      {handling}
    </HStack>
  );
}

export function SaksbehandlereKort({
  sak,
  saksbehandlerDetaljer,
  ansvarligSaksbehandler: ansvarligFraProps,
  erEier,
  kanTildeleSak = true,
  tillatteHandlinger,
  registrerteNotater = [],
  onNotatJournalført,
}: SaksbehandlereKortProps) {
  const [visOverforModal, setVisOverforModal] = useState(false);
  const [visDelTilgangModal, setVisDelTilgangModal] = useState(false);
  const [visTildelModal, setVisTildelModal] = useState(false);
  const [visSendTilAnnenEnhetModal, setVisSendTilAnnenEnhetModal] = useState(false);
  const [åpenSaksflyt, setÅpenSaksflyt] = useState<SaksflytStart | null>(null);
  const innloggetBruker = useInnloggetBruker();
  const kodeverk = useKodeverk();
  const fetcher = useFetcher();
  const tildelMegFetcher = useFetcher();
  const fristillFetcher = useFetcher();
  const stegregler = hentStegbaserteSaksregler(sak.steg);
  const kanSkrive = !innloggetBruker.erLesebruker;
  const erAktivStatus = sak.status === null || sak.status === "AKTIV";
  const kanEndreDeltTilgang = kanSkrive && stegregler.kanEndreDeltTilgang && erAktivStatus;
  // Ansvarlig kan fjerne deling i alle aktive steg uansett status, også når saken venter eller er i bero.
  const kanFjerneDeltTilgang = kanSkrive && stegregler.kanEndreDeltTilgang;
  const ansvarligSaksbehandler = ansvarligFraProps ?? sak.saksbehandlere.eier;
  const sakPath = RouteConfig.SAKER_DETALJ.replace(":sakId", getSaksreferanse(sak.id));
  const enhetskode = getSaksenhet(sak);
  const enhetsnavn = finnEnhetsnavn(kodeverk.enheter, enhetskode);

  function fjernDeltTilgang(navIdent: string) {
    fetcher.submit(
      { handling: "fjern_delt_tilgang", navIdent },
      { method: "post", action: sakPath },
    );
  }

  function handleTildelMeg() {
    tildelMegFetcher.submit({ handling: "TILDEL_MEG" }, { method: "post", action: sakPath });
  }

  // Kun sakens ansvarlige saksbehandler eller leder for sakens enhet kan endre ansvarlig saksbehandler og enhet.
  const kanFordele = kanFordeleSak(sak, erEier);
  // Ansvarlig eller leder kan endre ansvarlig saksbehandler i alle aktive steg uansett status.
  const kanEndreAnsvarlig = kanSkrive && stegregler.erAktiv && kanFordele;
  // Ansvarlig eller leder kan endre enhet i alle aktive steg uansett status.
  // Ufordelte saker kan bare flyttes i Opprettet og Strafferettslig vurdering.
  const kanEndreEnhet =
    kanSkrive &&
    stegregler.erAktiv &&
    kanFordele &&
    (ansvarligSaksbehandler !== null || stegregler.kanEndreEnhetForUfordeltSak);
  // Fristilling er tillatt uansett arbeidsstatus, også når saken venter eller er i bero.
  const kanFristilleAnsvarlig = kanSkrive && stegregler.kanFristilleAnsvarlig && kanFordele;
  const mottakereForOverføring = saksbehandlerDetaljer.filter((saksbehandler) =>
    kanOverføreTil(sak, saksbehandler),
  );
  const mottakereForTildeling = saksbehandlerDetaljer.filter((saksbehandler) =>
    kanTildeleTil(sak, saksbehandler),
  );
  const kanTildeleAndre = kanSkrive && mottakereForTildeling.length > 0;
  // Backend avviser fristilling og tildeling med 409 eller 403, og action returnerer { ok: false, feil } i stedet for å kaste.
  const fristillFeil = hentFetcherFeil(fristillFetcher);
  const tildelMegFeil = hentFetcherFeil(tildelMegFetcher);
  const kanEndreStatus =
    kanSkrive &&
    erEier &&
    tillatteHandlinger?.handlinger.some((handling) => handling.type === "ENDRE_STATUS");
  const kanEndreSteg =
    kanSkrive && erEier && tillatteHandlinger && hentHandlinger(tillatteHandlinger).length > 0;
  const erAvsluttet = sak.steg === "AVSLUTTET";
  const statusTag = hentStatusTag(sak);
  const sluttresultatDetaljer = hentSluttresultatDetaljer(
    sak.resultat,
    sak.ytelser,
    registrerteNotater,
  );

  return (
    <>
      <VStack gap="space-20">
        <VStack gap="space-16" className="rounded-lg bg-ax-bg-neutral-soft p-4">
          <Heading level="2" size="small">
            {erAvsluttet ? "Steg og resultat" : "Steg og status"}
          </Heading>

          <VStack gap="space-2">
            <Detail className="text-ax-text-neutral-subtle" uppercase>
              Steg
            </Detail>
            <HStack justify="space-between" align="center" gap="space-4">
              <div className="min-w-0">
                <AvkortetTag variant="moderate" data-color={STEG_FARGE} size="medium">
                  {formaterSteg(sak.steg)}
                </AvkortetTag>
              </div>
              {kanEndreSteg && (
                <ResponsivEndreKnapp
                  ariaLabel="Endre steg"
                  onClick={() => setÅpenSaksflyt("meny")}
                />
              )}
            </HStack>
          </VStack>

          <hr className="border-ax-border-neutral-subtle" />

          {erAvsluttet ? (
            <VStack gap="space-8" className="mb-2">
              <Detail className="text-ax-text-neutral-subtle" uppercase>
                Resultat
              </Detail>
              <div className="min-w-0">
                <AvkortetTag variant="moderate" data-color={statusTag.farge} size="medium">
                  {statusTag.tekst}
                </AvkortetTag>
              </div>
              {sluttresultatDetaljer.length > 0 && (
                <VStack as="dl" gap="space-8">
                  {sluttresultatDetaljer.map(({ etikett, verdi, verdier }) => (
                    <div key={etikett}>
                      <BodyShort as="dt" size="small" textColor="subtle">
                        {etikett}
                      </BodyShort>
                      {(verdier ?? [verdi]).map((linje) => (
                        <BodyShort key={linje} as="dd" weight="semibold">
                          {linje}
                        </BodyShort>
                      ))}
                    </div>
                  ))}
                </VStack>
              )}
            </VStack>
          ) : (
            <VStack gap="space-2" className="mb-2">
              <Detail className="text-ax-text-neutral-subtle" uppercase>
                Status
              </Detail>
              <HStack justify="space-between" align="center" gap="space-4">
                <div className="min-w-0">
                  <AvkortetTag variant="moderate" data-color={statusTag.farge} size="medium">
                    {statusTag.tekst}
                  </AvkortetTag>
                </div>
                {kanEndreStatus && (
                  <ResponsivEndreKnapp
                    ariaLabel="Endre status"
                    onClick={() => setÅpenSaksflyt("endre-status")}
                  />
                )}
              </HStack>
            </VStack>
          )}
        </VStack>

        <VStack gap="space-12" className="rounded-lg bg-ax-bg-neutral-soft p-4">
          <Heading level="2" size="small">
            Tilhørighet
          </Heading>

          <VStack gap="space-2">
            <Detail className="text-ax-text-neutral-subtle" uppercase>
              Enhet
            </Detail>

            <HStack justify="space-between" align="center">
              <BodyShort weight="semibold" size="small">
                {enhetsnavn || "Ingen"}
              </BodyShort>

              {kanEndreEnhet && (
                <ResponsivEndreKnapp
                  ariaLabel="Endre enhet"
                  onClick={() => setVisSendTilAnnenEnhetModal(true)}
                />
              )}
            </HStack>
          </VStack>

          <hr className="border-ax-border-neutral-subtle" />

          <VStack gap="space-2">
            <Detail className="text-ax-text-neutral-subtle" uppercase>
              Saksbehandler
            </Detail>

            {ansvarligSaksbehandler ? (
              <SaksbehandlerRad
                saksbehandler={ansvarligSaksbehandler}
                handling={
                  kanEndreAnsvarlig || kanFristilleAnsvarlig ? (
                    <HStack gap="space-2" align="center">
                      {kanEndreAnsvarlig && (
                        <ResponsivEndreKnapp
                          ariaLabel="Endre ansvarlig saksbehandler"
                          onClick={() => setVisOverforModal(true)}
                        />
                      )}
                      {kanFristilleAnsvarlig && (
                        <Button
                          type="button"
                          variant="tertiary"
                          size="xsmall"
                          loading={fristillFetcher.state !== "idle"}
                          onClick={() =>
                            fristillFetcher.submit(
                              { handling: "FRISTILL" },
                              { method: "post", action: sakPath },
                            )
                          }
                        >
                          Fjern
                        </Button>
                      )}
                    </HStack>
                  ) : null
                }
              />
            ) : (
              <BodyShort className="text-ax-text-neutral-subtle mb-2">
                Ingen ansvarlig saksbehandler satt.
              </BodyShort>
            )}

            {fristillFeil && (
              <Alert variant="error" size="small">
                {fristillFeil}
              </Alert>
            )}
            <Innsendingsfeil svar={fristillFetcher.data} tekster={INNSENDINGSFEIL.fristill} />

            {/* En fristilt sak kan ligge i bero eller vente på informasjon og må likevel kunne tas. */}
            {kanSkrive && stegregler.erAktiv && !ansvarligSaksbehandler && (
              <VStack gap="space-8">
                {kanTildeleSak ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    icon={<PersonPlusIcon aria-hidden />}
                    onClick={handleTildelMeg}
                    loading={tildelMegFetcher.state !== "idle"}
                  >
                    Tildel meg
                  </Button>
                ) : null}
                {kanTildeleAndre && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="small"
                    icon={<PersonPencilIcon aria-hidden />}
                    onClick={() => setVisTildelModal(true)}
                  >
                    Tildel saksbehandler
                  </Button>
                )}
                {tildelMegFeil && (
                  <Alert variant="error" size="small">
                    {tildelMegFeil}
                  </Alert>
                )}
                <Innsendingsfeil svar={tildelMegFetcher.data} tekster={INNSENDINGSFEIL.tildelMeg} />
              </VStack>
            )}
          </VStack>

          <hr className="border-ax-border-neutral-subtle" />

          <VStack gap="space-2" className="mb-2">
            <Detail className="text-ax-text-neutral-subtle" uppercase>
              Delt tilgang
            </Detail>
            {sak.saksbehandlere.deltMed.length > 0 ? (
              sak.saksbehandlere.deltMed.map((saksbehandler) => (
                <SaksbehandlerRad
                  key={saksbehandler.navIdent}
                  saksbehandler={saksbehandler}
                  handling={
                    erEier && kanFjerneDeltTilgang ? (
                      <Tooltip content={`Fjern deling med ${saksbehandler.navn}`}>
                        <Button
                          type="button"
                          variant="tertiary"
                          size="xsmall"
                          icon={<XMarkIcon aria-hidden />}
                          onClick={() => fjernDeltTilgang(saksbehandler.navIdent)}
                          aria-label={`Fjern deling med ${saksbehandler.navn}`}
                        >
                          <span className="hidden xl:inline">Fjern</span>
                        </Button>
                      </Tooltip>
                    ) : null
                  }
                />
              ))
            ) : (
              <HStack justify="space-between" align="center">
                <BodyShort textColor="subtle">Ingen</BodyShort>
                {erEier && kanEndreDeltTilgang && ansvarligSaksbehandler && (
                  <Tooltip content="Legg til delt tilgang">
                    <Button
                      type="button"
                      variant="tertiary"
                      size="xsmall"
                      icon={<PersonPlusIcon aria-hidden />}
                      aria-label="Legg til delt tilgang"
                      onClick={() => setVisDelTilgangModal(true)}
                    >
                      <span className="hidden xl:inline">Legg til</span>
                    </Button>
                  </Tooltip>
                )}
              </HStack>
            )}
            <Innsendingsfeil svar={fetcher.data} tekster={INNSENDINGSFEIL.fjernTilgang} />
          </VStack>

          {erEier &&
            kanEndreDeltTilgang &&
            ansvarligSaksbehandler &&
            sak.saksbehandlere.deltMed.length > 0 && (
              <Box className="flex justify-start">
                <Tooltip content="Legg til delt tilgang">
                  <Button
                    type="button"
                    variant="tertiary"
                    size="xsmall"
                    icon={<PersonPlusIcon aria-hidden />}
                    aria-label="Legg til delt tilgang"
                    onClick={() => setVisDelTilgangModal(true)}
                  >
                    <span className="hidden xl:inline">Legg til</span>
                  </Button>
                </Tooltip>
              </Box>
            )}
        </VStack>
      </VStack>

      <DelTilgangModal
        sakId={String(sak.id)}
        saksbehandlerDetaljer={saksbehandlerDetaljer}
        åpen={visDelTilgangModal}
        onClose={() => setVisDelTilgangModal(false)}
      />
      <OverforAnsvarligModal
        sakId={String(sak.id)}
        saksbehandlerDetaljer={mottakereForOverføring}
        åpen={visOverforModal}
        onClose={() => setVisOverforModal(false)}
      />
      <TildelSaksbehandlerModal
        sakId={String(sak.id)}
        sakOpprettet={sak.opprettet}
        saksbehandlere={[]}
        saksbehandlerDetaljer={mottakereForTildeling}
        åpen={visTildelModal}
        onClose={() => setVisTildelModal(false)}
      />
      <SendTilAnnenEnhetModal
        sakId={String(sak.id)}
        steg={sak.steg}
        nåværendeEnhet={getSaksenhet(sak)}
        ansvarligSaksbehandler={ansvarligSaksbehandler}
        saksbehandlerDetaljer={saksbehandlerDetaljer}
        innloggetNavIdent={innloggetBruker.navIdent}
        åpen={visSendTilAnnenEnhetModal}
        onClose={() => setVisSendTilAnnenEnhetModal(false)}
      />
      {tillatteHandlinger && åpenSaksflyt && (
        <SaksflytModal
          sakId={String(sak.id)}
          sakOpprettet={sak.opprettet}
          tillatteHandlinger={tillatteHandlinger}
          start={åpenSaksflyt}
          registrerteNotater={registrerteNotater}
          onNotatJournalført={onNotatJournalført}
          onClose={() => setÅpenSaksflyt(null)}
        />
      )}
    </>
  );
}
