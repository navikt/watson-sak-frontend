import {
  ClockIcon,
  EnvelopeClosedIcon,
  FileIcon,
  FileTextIcon,
  GavelIcon,
} from "@navikt/aksel-icons";
import {
  Accordion,
  BodyShort,
  Button,
  Heading,
  HGrid,
  HStack,
  LinkCard,
  Loader,
  Modal,
  Search,
  VStack,
} from "@navikt/ds-react";
import { type ReactNode, useState } from "react";
import { Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import type { KontrollsakSteg } from "~/saker/types.backend";
import {
  BREVMAL_BESKRIVELSE,
  erMalTilgjengelig,
  MAL_GRUPPE,
  MAL_KATEGORI,
  MAL_NAVN,
  NYE_INNHENTINGSMALER,
  type MalGruppe,
  type MalId,
} from "./dokument/maler";
import { type SistBruktMal, useSistBrukteMaler } from "./useSistBrukteMaler";

const MAL_IDER = Object.keys(MAL_NAVN) as MalId[];

type Valg = SistBruktMal;

/** Rekkefølge og overskrifter for gruppene. Brevgruppene vises i accordion. */
const GRUPPER: { gruppe: MalGruppe; tittel: string; iAccordion: boolean }[] = [
  { gruppe: "rapport", tittel: "Rapportmaler", iAccordion: false },
  { gruppe: "anmeldelse", tittel: "Anmeldelse", iAccordion: false },
  { gruppe: "innhenting", tittel: "Innhentingsbrev", iAccordion: true },
  { gruppe: "purring", tittel: "Purrebrev", iAccordion: true },
  { gruppe: "orientering", tittel: "Orienteringsbrev", iAccordion: true },
];

type OpprettDokumentModalProps = {
  åpen: boolean;
  /** Sakens steg. Styrer hvilke maler som vises. */
  steg: KontrollsakSteg;
  oppretter: boolean;
  svar?: unknown;
  /** Styres av feature-flagget `watson-sak-nye-innhentingsmaler`. */
  visNyeInnhentingsmaler: boolean;
  onClose: () => void;
  onVelg: (valg?: Valg) => void;
};

/** Rapportmaler finnes i to varianter. Brevmaler har én. */
function valgForMal(malId: MalId): Valg[] {
  return MAL_KATEGORI[malId] === "rapport"
    ? [
        { malId, erStraffesak: false },
        { malId, erStraffesak: true },
      ]
    : [{ malId, erStraffesak: false }];
}

function undertekst({ malId, erStraffesak }: Valg): string {
  if (MAL_KATEGORI[malId] === "brev") return BREVMAL_BESKRIVELSE[malId] ?? "";
  return erStraffesak ? "Straffesak" : "Ikke straffesak";
}

function nøkkel({ malId, erStraffesak }: Valg): string {
  return `${malId}-${erStraffesak ? "straffesak" : "ikke-straffesak"}`;
}

function passerSøk(valg: Valg, søk: string): boolean {
  const tekst = `${MAL_NAVN[valg.malId]} ${undertekst(valg)}`.toLocaleLowerCase("nb");
  return søk
    .toLocaleLowerCase("nb")
    .split(/\s+/)
    .filter(Boolean)
    .every((ord) => tekst.includes(ord));
}

function Malkort({
  ikon,
  tittel,
  beskrivelse,
  ariaLabel,
  onClick,
}: {
  ikon: ReactNode;
  tittel: string;
  beskrivelse: string;
  ariaLabel?: string;
  onClick: () => void;
}) {
  return (
    <LinkCard size="small" className="h-full">
      <LinkCard.Icon>{ikon}</LinkCard.Icon>
      <LinkCard.Title as="span">
        <LinkCard.Anchor asChild>
          <button
            type="button"
            onClick={onClick}
            aria-label={ariaLabel}
            className="cursor-pointer text-left"
          >
            {tittel}
          </button>
        </LinkCard.Anchor>
      </LinkCard.Title>
      <LinkCard.Description>{beskrivelse}</LinkCard.Description>
    </LinkCard>
  );
}

function MalValg({ valg, onVelg }: { valg: Valg; onVelg: (valg: Valg) => void }) {
  const erBrev = MAL_KATEGORI[valg.malId] === "brev";
  const Ikon = erBrev ? EnvelopeClosedIcon : valg.erStraffesak ? GavelIcon : FileTextIcon;
  const tekst = undertekst(valg);

  return (
    <Malkort
      ikon={<Ikon aria-hidden fontSize="1.5rem" />}
      tittel={MAL_NAVN[valg.malId]}
      beskrivelse={tekst}
      ariaLabel={erBrev ? MAL_NAVN[valg.malId] : `${MAL_NAVN[valg.malId]} ${tekst}`}
      onClick={() => onVelg(valg)}
    />
  );
}

function Malrutenett({
  valg,
  kolonner = 2,
  onVelg,
}: {
  valg: Valg[];
  kolonner?: 1 | 2;
  onVelg: (valg: Valg) => void;
}) {
  return (
    <HGrid columns={{ xs: 1, sm: kolonner }} gap="space-8">
      {valg.map((v) => (
        <MalValg key={nøkkel(v)} valg={v} onVelg={onVelg} />
      ))}
    </HGrid>
  );
}

function Seksjon({
  tittel,
  ikon,
  children,
}: {
  tittel: string;
  ikon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <VStack gap="space-12" as="section" aria-label={tittel}>
      <HStack gap="space-8" align="center">
        {ikon}
        <Heading level="2" size="xsmall">
          {tittel}
        </Heading>
      </HStack>
      {children}
    </VStack>
  );
}

export function OpprettDokumentModal({
  åpen,
  steg,
  oppretter,
  svar,
  visNyeInnhentingsmaler,
  onClose,
  onVelg,
}: OpprettDokumentModalProps) {
  const erSynlig = (malId: MalId) =>
    erMalTilgjengelig(malId, steg) &&
    (visNyeInnhentingsmaler || !NYE_INNHENTINGSMALER.includes(malId));
  const [søk, setSøk] = useState("");
  const { sistBrukte, registrer } = useSistBrukteMaler();

  const tilgjengelige = MAL_IDER.filter(erSynlig);
  const valgIGruppe = (gruppe: MalGruppe) =>
    tilgjengelige.filter((malId) => MAL_GRUPPE[malId] === gruppe).flatMap(valgForMal);
  const sistBrukteTilgjengelige = sistBrukte.filter(({ malId }) => erSynlig(malId));

  const lukk = () => {
    setSøk("");
    onClose();
  };

  const velg = (valg?: Valg) => {
    if (valg) registrer(valg);
    setSøk("");
    onVelg(valg);
  };

  const søker = søk.trim().length > 0;
  const treff = GRUPPER.map((g) => ({
    ...g,
    valg: valgIGruppe(g.gruppe).filter((v) => passerSøk(v, søk.trim())),
  })).filter((g) => g.valg.length > 0);
  const antallTreff = treff.reduce((sum, g) => sum + g.valg.length, 0);

  return (
    <Modal
      open={åpen}
      onClose={oppretter ? undefined : lukk}
      header={{ heading: "Opprett dokument", closeButton: !oppretter }}
      width="52rem"
    >
      <Modal.Body>
        <Innsendingsfeil svar={svar} tekster={INNSENDINGSFEIL.opprettDokument} />
        {oppretter ? (
          <div className="flex justify-center py-[var(--ax-space-48)]">
            <Loader size="large" title="Oppretter dokument" />
          </div>
        ) : (
          <VStack gap="space-24">
            <Search
              label="Søk etter mal"
              hideLabel={false}
              variant="simple"
              value={søk}
              onChange={setSøk}
              onClear={() => setSøk("")}
            />

            {/* Montert hele tiden, slik at skjermlesere annonserer endringer i søkeresultatet */}
            <div role="status" className="empty:absolute">
              {søker &&
                (antallTreff > 0 ? (
                  <BodyShort>
                    {antallTreff === 1 ? "1 mal passer" : `${antallTreff} maler passer`} med søket
                  </BodyShort>
                ) : (
                  <VStack gap="space-4">
                    <Heading level="2" size="small">
                      Ingen maler passer med «{søk.trim()}»
                    </Heading>
                    <BodyShort>
                      Sjekk stavingen eller prøv et annet ord. Du kan også starte med et blankt
                      dokument.
                    </BodyShort>
                  </VStack>
                ))}
            </div>

            {søker ? (
              treff.map(({ gruppe, tittel, valg }) => (
                <Seksjon key={gruppe} tittel={tittel}>
                  <Malrutenett valg={valg} onVelg={velg} />
                </Seksjon>
              ))
            ) : (
              <>
                {sistBrukteTilgjengelige.length > 0 && (
                  <Seksjon tittel="Sist brukt" ikon={<ClockIcon aria-hidden fontSize="1.25rem" />}>
                    <Malrutenett valg={sistBrukteTilgjengelige} kolonner={1} onVelg={velg} />
                  </Seksjon>
                )}

                {GRUPPER.filter((g) => !g.iAccordion).map(({ gruppe, tittel }) => {
                  const valg = valgIGruppe(gruppe);
                  return valg.length > 0 ? (
                    <Seksjon key={gruppe} tittel={tittel}>
                      <Malrutenett valg={valg} onVelg={velg} />
                    </Seksjon>
                  ) : null;
                })}

                {GRUPPER.some((g) => g.iAccordion && valgIGruppe(g.gruppe).length > 0) && (
                  <Seksjon tittel="Brevmaler">
                    <Accordion size="small">
                      {GRUPPER.filter((g) => g.iAccordion).map(({ gruppe, tittel }) => {
                        const valg = valgIGruppe(gruppe);
                        return valg.length > 0 ? (
                          <Accordion.Item key={gruppe}>
                            <Accordion.Header>
                              {tittel} ({valg.length})
                            </Accordion.Header>
                            <Accordion.Content>
                              <Malrutenett valg={valg} onVelg={velg} />
                            </Accordion.Content>
                          </Accordion.Item>
                        ) : null;
                      })}
                    </Accordion>
                  </Seksjon>
                )}
              </>
            )}

            <Malkort
              ikon={<FileIcon aria-hidden fontSize="1.5rem" />}
              tittel="Blankt dokument"
              beskrivelse="Start fra en tom side"
              onClick={() => velg()}
            />
          </VStack>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button type="button" variant="secondary" onClick={lukk} disabled={oppretter}>
          Avbryt
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
