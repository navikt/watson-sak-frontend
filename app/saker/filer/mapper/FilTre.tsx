import {
  ChevronDownIcon,
  ChevronUpIcon,
  FolderFileIcon,
  FolderIcon,
  LinkIcon,
  PencilIcon,
  TrashIcon,
} from "@navikt/aksel-icons";
import {
  ActionMenu,
  Alert,
  BodyShort,
  Detail,
  HStack,
  Link,
  Loader,
  Tooltip,
} from "@navikt/ds-react";
import { useCallback, useId, useMemo, useRef, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import { sporHendelse } from "~/analytics/analytics";
import { Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { RouteConfig } from "~/routeConfig";
import { formaterDato as formaterDokumentdato } from "~/utils/date-utils";
import { formaterStorrelse } from "~/utils/number-utils";
import { SlettDokumentModal } from "../dokument/SlettDokumentModal";
import { useDokumentSletting } from "../dokument/useDokumentSletting";
import { DokumentIkon } from "../dokument-ikon";
import { DokumentPdfKnapp, DokumentPdfNedlasting, useFilSletting } from "../element-handlinger";
import { filTypeIkon, filTypeTekst } from "../fil-type-utils";
import { formaterDato, ÅpneFilKnapp } from "../fil-visning-utils";
import { FilerRad } from "../FilerRad";
import { OmdøpFilModal } from "../OmdøpFilModal";
import type { DokumentNode, FilResponse } from "../typer";
import {
  antallFilerITre,
  byggFilTre,
  flatMappeliste,
  type FilTreNode,
  type MappeTreNode,
} from "./bygg-filtre";
import { Elementmeny, kontekstmeny } from "./Elementmeny";
import { FlyttTilMappeModal, GiNyttNavnMappeModal, type FlyttbartElement } from "./MappeModaler";
import { forelder, mappenavn } from "./mappesti";
import { useMappehandling } from "./useMappehandling";
import { useDraOgSlipp } from "./useDraOgSlipp";

/** Hvor noe slippes: en mappesti, eller `null` for rotnivå. */
type Slippmål = string | null;

type ÅpenModal =
  | { type: "gi-nytt-navn"; sti: string }
  | { type: "flytt"; element: FlyttbartElement }
  | { type: "gi-nytt-navn-fil"; fil: FilResponse }
  | null;

function antallFilerTekst(antall: number) {
  return antall === 1 ? "1 fil" : `${antall} filer`;
}

function lastNedFil(url: string) {
  const lenke = document.createElement("a");
  lenke.href = url;
  lenke.download = "";
  lenke.click();
}

interface FilTreProps {
  /** Alle mappestier på saken, også tomme mapper. */
  mapper: string[];
  /** Arkiverte elementer filtreres bort, de vises bare under Arkivert. */
  dokumenter: DokumentNode[];
  filer: FilResponse[];
  sakId: string;
  /** Om brukeren kan slette dokumenter. */
  redigerbar: boolean;
  /**
   * Om brukeren kan opprette, omdøpe og flytte mapper, og omdøpe og flytte filer.
   * Følger retten til å laste opp filer, se `kanLasteOppFiler` i `sakstilgang.ts`.
   */
  kanEndreMapper: boolean;
  /** Om PDF-forhåndsvisning og de tilhørende menyvalgene er aktivert. */
  visPdfForhandsvisning: boolean;
  /**
   * Om brukeren kan slette filer og mapper og flytte dokumenter.
   * Krever endretilgang, se `kanEndreSak` i `sakstilgang.ts`.
   */
  kanEndreFiler: boolean;
  /** Om en opplasting pågår (styrt av `SakFilområde`, som eier «Last opp fil»-knappen). */
  lasterOpp?: boolean;
  /** Feilmelding fra en mislykket opplasting (styrt av `SakFilområde`). */
  feilFraServer?: string | null;
  /** Teknisk svar fra en mislykket opplasting (styrt av `SakFilområde`). */
  tekniskFeilSvar?: unknown;
}

/**
 * Viser dokumenter og opplastede filer i en mappestruktur. Mappene er lukket når siden lastes.
 * Brukere som kan endre mapper, kan flytte mapper, dokumenter og filer med dra og slipp, eller med
 * «Flytt til …» fra menyen når de bruker tastatur.
 */
export function FilTre({
  mapper,
  dokumenter,
  filer,
  sakId,
  redigerbar,
  kanEndreMapper,
  kanEndreFiler,
  visPdfForhandsvisning,
  lasterOpp = false,
  feilFraServer = null,
  tekniskFeilSvar,
}: FilTreProps) {
  const tre = useMemo(() => byggFilTre(mapper, dokumenter, filer), [mapper, dokumenter, filer]);
  const navigate = useNavigate();
  const alleMapper = useMemo(() => flatMappeliste(tre).map((mappe) => mappe.sti), [tre]);
  const [åpneMapper, settÅpneMapper] = useState<Set<string>>(() => new Set());
  const [rotÅpen, settRotÅpen] = useState(true);
  const [modal, settModal] = useState<ÅpenModal>(null);
  const treRef = useRef<HTMLDivElement>(null);
  const [statusmelding, settStatusmelding] = useState("");
  const [pdfNedlastingFeil, settPdfNedlastingFeil] = useState<string | null>(null);
  const settÅpen = useCallback((sti: string, åpen: boolean) => {
    settÅpneMapper((forrige) => {
      if (forrige.has(sti) === åpen) return forrige;
      const neste = new Set(forrige);
      if (åpen) neste.add(sti);
      else neste.delete(sti);
      return neste;
    });
  }, []);
  const mappehandling = useMappehandling(sakId);
  const { dras, slippmål, draProps, slippProps, kanSlippe, fjernSlippmål } = useDraOgSlipp({
    alleMapper,
    kanEndreMapper,
    kanFlytteDokumenter: kanEndreFiler,
    mappehandling,
    settÅpen,
  });
  const treId = useId();
  const sletting = useDokumentSletting({ sakId, kilde: "dokumentliste" });
  const filsletting = useFilSletting(sakId);
  /** Nøkkelen til elementet med åpen meny. Bare én meny kan være åpen om gangen. */
  const [åpenMeny, settÅpenMeny] = useState<string | null>(null);

  function menyProps(nøkkel: string) {
    return {
      åpen: åpenMeny === nøkkel,
      onOpenChange: (åpen: boolean) => settÅpenMeny(åpen ? nøkkel : null),
    };
  }

  /**
   * Raden med den fokuserte menyknappen forsvinner når mappen slettes. Fokus flyttes til
   * overordnet mappe, eller til rotmappen hvis mappen lå rett under den.
   */
  function flyttFokusEtterSletting(forelderSti: string | null) {
    const tre = treRef.current;
    if (!tre) return;
    const forelderKnapp = [...tre.querySelectorAll<HTMLElement>("[data-mappe-sti]")].find(
      (knapp) => knapp.dataset.mappeSti === forelderSti,
    );
    (forelderKnapp ?? tre.querySelector<HTMLElement>("[data-tre-rot]") ?? tre).focus();
  }

  function renderNoder(noder: FilTreNode[], mappe: string | null) {
    return noder.map((node) => {
      if (node.type === "mappe") {
        return renderMappe(node);
      }
      if (node.type === "dokument") {
        return renderDokument(node.dokument, mappe);
      }
      return renderFil(node.fil, mappe);
    });
  }

  function renderMappe(mappe: MappeTreNode) {
    const åpen = åpneMapper.has(mappe.sti);
    const erSlippmål = slippmål === mappe.sti;
    const erTom = mappe.barn.length === 0;
    // Stien kan inneholde mellomrom, som ikke er lov i en id som `aria-controls` peker på.
    const innholdId = `${treId}-mappe-${encodeURIComponent(mappe.sti)}`;
    const menynøkkel = `mappe:${mappe.sti}`;

    return (
      <li
        key={`mappe:${mappe.sti}`}
        className={`rounded-sm border-b border-ax-border-neutral-subtle last:border-b-0 ${
          erSlippmål ? "bg-ax-bg-accent-soft outline-2 outline-ax-border-accent" : ""
        }`}
        {...draProps({ type: "mappe", sti: mappe.sti }, mappe.sti)}
      >
        <HStack
          align="center"
          gap="space-4"
          wrap={false}
          className="group/rad"
          onContextMenu={kanEndreMapper ? kontekstmeny(() => settÅpenMeny(menynøkkel)) : undefined}
        >
          <button
            type="button"
            aria-expanded={åpen}
            data-mappe-sti={mappe.sti}
            aria-controls={åpen ? innholdId : undefined}
            onClick={() => settÅpen(mappe.sti, !åpen)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm py-[10px] text-left hover:bg-ax-bg-neutral-moderate-hover focus-visible:outline-2 focus-visible:outline-ax-border-focus"
          >
            <FolderIcon aria-hidden className="size-5 shrink-0 text-ax-icon-neutral" />
            <BodyShort as="span" weight="semibold" className="truncate">
              {mappe.navn}
            </BodyShort>
            <BodyShort
              as="span"
              size="small"
              className="ml-auto shrink-0 pl-4 text-ax-text-neutral-subtle"
            >
              {antallFilerTekst(mappe.antallFiler)}
            </BodyShort>
            <span className="shrink-0 pr-1" aria-hidden>
              {åpen ? <ChevronUpIcon /> : <ChevronDownIcon />}
            </span>
          </button>
          {kanEndreMapper && (
            <Elementmeny label={`Handlinger for mappen ${mappe.navn}`} {...menyProps(menynøkkel)}>
              <ActionMenu.Item
                icon={<PencilIcon />}
                onSelect={() => settModal({ type: "gi-nytt-navn", sti: mappe.sti })}
              >
                Gi nytt navn
              </ActionMenu.Item>
              <ActionMenu.Item
                icon={<FolderFileIcon />}
                onSelect={() =>
                  settModal({ type: "flytt", element: { type: "mappe", sti: mappe.sti } })
                }
              >
                Flytt til …
              </ActionMenu.Item>
              {kanEndreFiler && <ActionMenu.Divider />}
              {kanEndreFiler && (
                <ActionMenu.Item
                  variant="danger"
                  icon={<TrashIcon />}
                  disabled={!erTom}
                  onSelect={() => {
                    const slettet = mappehandling.utfør(
                      { handling: "slett", sti: mappe.sti },
                      () => {
                        settStatusmelding(`Mappen «${mappenavn(mappe.sti)}» er slettet`);
                        flyttFokusEtterSletting(forelder(mappe.sti));
                      },
                    );
                    if (slettet) {
                      sporHendelse("mappe slettet");
                    }
                  }}
                >
                  {erTom ? "Slett mappe" : "Slett mappe (må være tom)"}
                </ActionMenu.Item>
              )}
            </Elementmeny>
          )}
        </HStack>
        {åpen && (
          <ul
            id={innholdId}
            aria-label={mappe.navn}
            className="mb-2 ml-[9px] flex flex-col border-l-2 border-ax-border-neutral-subtle pl-3"
          >
            {erTom ? (
              <li>
                <Detail className="py-2 text-ax-text-neutral-subtle">Mappen er tom</Detail>
              </li>
            ) : (
              renderNoder(mappe.barn, mappe.sti)
            )}
          </ul>
        )}
      </li>
    );
  }

  function flyttValg(element: FlyttbartElement) {
    const kanFlytte = element.type === "dokument" ? kanEndreFiler : kanEndreMapper;
    if (!kanFlytte) return null;
    return (
      <ActionMenu.Item
        icon={<FolderFileIcon />}
        onSelect={() => settModal({ type: "flytt", element })}
      >
        Flytt til …
      </ActionMenu.Item>
    );
  }

  /** Radattributter for dra og slipp, og høyreklikk når raden har en meny. */
  function radProps(element: FlyttbartElement, mappe: Slippmål, harMeny: boolean) {
    const nøkkel = `${element.type}:${element.type === "mappe" ? element.sti : element.id}`;
    return {
      ...draProps(element, mappe),
      onContextMenu: harMeny ? kontekstmeny(() => settÅpenMeny(nøkkel)) : undefined,
    };
  }

  function renderDokument(dokument: DokumentNode, mappe: Slippmål) {
    const tittel = dokument.tittel || "Uten tittel";
    const element = { type: "dokument", id: dokument.id, navn: tittel, mappe } as const;
    const dokumentUrl = RouteConfig.SAKER_DOKUMENT.replace(":sakId", sakId).replace(
      ":docId",
      dokument.id,
    );
    const harMeny = visPdfForhandsvisning || kanEndreFiler || redigerbar;
    return (
      <FilerRad
        key={`dokument:${dokument.id}`}
        type="dokument"
        ikon={DokumentIkon}
        tittel={
          <Link as={RouterLink} to={dokumentUrl}>
            {tittel}
          </Link>
        }
        metadata={`Redigerbart · Opprettet i Watson Sak · Sist endret ${formaterDokumentdato(dokument.endretDato)}`}
        liProps={radProps(element, mappe, harMeny)}
        handlinger={
          <HStack gap="space-1" align="center" wrap={false}>
            {visPdfForhandsvisning && <DokumentPdfKnapp dokument={dokument} sakId={sakId} />}
            {harMeny && (
              <Elementmeny
                label={`Handlinger for ${tittel}`}
                {...menyProps(`dokument:${dokument.id}`)}
              >
                {visPdfForhandsvisning && (
                  <>
                    <DokumentPdfNedlasting
                      dokument={dokument}
                      sakId={sakId}
                      onFeil={settPdfNedlastingFeil}
                    />
                    <ActionMenu.Item onSelect={() => navigate(dokumentUrl)}>
                      Rediger i Watson Sak
                    </ActionMenu.Item>
                  </>
                )}
                {flyttValg(element)}
                {redigerbar && (
                  <ActionMenu.Item
                    variant="danger"
                    icon={<TrashIcon />}
                    onSelect={() => sletting.start(dokument)}
                  >
                    Slett
                  </ActionMenu.Item>
                )}
              </Elementmeny>
            )}
          </HStack>
        }
      />
    );
  }

  function renderFil(fil: FilResponse, mappe: Slippmål) {
    const element = { type: "fil", id: fil.id, navn: fil.filnavn, mappe } as const;
    const harMeny = visPdfForhandsvisning || kanEndreMapper || kanEndreFiler;
    const lastNedOriginalUrl = `${RouteConfig.API.SAK_FIL.replace(":sakId", sakId).replace(":filId", fil.id)}?nedlasting=true`;
    const lastNedSomPdfUrl = `${RouteConfig.API.SAK_FIL_PDF.replace(":sakId", sakId).replace(":filId", fil.id)}?nedlasting=true`;
    const harOriginalPdf = fil.contentType === "application/pdf";
    const kanLasteNedGenerertPdf = fil.pdfStatus === "KLAR" || fil.pdfStatus === "IKKE_GENERERT";
    return (
      <FilerRad
        key={`fil:${fil.id}`}
        type="fil"
        ikon={filTypeIkon(fil.contentType)}
        tittel={fil.filnavn}
        tag={
          fil.bruktIDokumenter.length > 0 && (
            <Tooltip
              content={`I bruk i: ${fil.bruktIDokumenter.map((d) => d.tittel || "Uten tittel").join(", ")}`}
            >
              <LinkIcon
                aria-label={`Filen er i bruk i ${fil.bruktIDokumenter.length} dokument(er)`}
                className="text-ax-text-neutral-subtle"
              />
            </Tooltip>
          )
        }
        metadata={`Opplastet · ${filTypeTekst(fil.contentType)} · ${formaterStorrelse(fil.storrelse)} · Lastet opp ${formaterDato(fil.opprettet)}`}
        liProps={radProps(element, mappe, harMeny)}
        handlinger={
          <HStack gap="space-1" align="center" wrap={false}>
            <ÅpneFilKnapp fil={fil} sakId={sakId} visPdfForhandsvisning={visPdfForhandsvisning} />
            {harMeny && (
              <Elementmeny label={`Handlinger for ${fil.filnavn}`} {...menyProps(`fil:${fil.id}`)}>
                {visPdfForhandsvisning &&
                  (harOriginalPdf ? (
                    <ActionMenu.Item onSelect={() => lastNedFil(lastNedOriginalUrl)}>
                      Last ned som PDF
                    </ActionMenu.Item>
                  ) : (
                    <>
                      <ActionMenu.Item onSelect={() => lastNedFil(lastNedOriginalUrl)}>
                        Last ned original
                      </ActionMenu.Item>
                      {kanLasteNedGenerertPdf && (
                        <ActionMenu.Item onSelect={() => lastNedFil(lastNedSomPdfUrl)}>
                          Last ned som PDF
                        </ActionMenu.Item>
                      )}
                    </>
                  ))}
                {flyttValg(element)}
                {kanEndreMapper && (
                  <ActionMenu.Item
                    icon={<PencilIcon />}
                    onSelect={() => settModal({ type: "gi-nytt-navn-fil", fil })}
                  >
                    Gi nytt navn
                  </ActionMenu.Item>
                )}
                {kanEndreFiler && (
                  <>
                    <ActionMenu.Divider />
                    <ActionMenu.Item
                      variant="danger"
                      icon={<TrashIcon />}
                      onSelect={() => filsletting.start(fil)}
                    >
                      Slett
                    </ActionMenu.Item>
                  </>
                )}
              </Elementmeny>
            )}
          </HStack>
        }
      />
    );
  }

  const rotErSlippmål = slippmål === null;
  const rotInnholdId = `${treId}-rot`;

  return (
    <div ref={treRef} tabIndex={-1} className="outline-none">
      <div aria-live="polite" className="sr-only">
        {statusmelding}
      </div>
      {/* Feil fra opplasting og fra mappehandlinger vises hver for seg, så en gammel
          opplastingsfeil ikke skjuler feilen fra handlingen som nettopp feilet. */}
      <Innsendingsfeil svar={tekniskFeilSvar} tekster={INNSENDINGSFEIL.lastOppFil} />
      {feilFraServer && (
        <Alert variant="error" size="small" className="mb-2">
          {feilFraServer}
        </Alert>
      )}
      <Innsendingsfeil
        svar={mappehandling.tekniskFeilSvar}
        tekster={mappehandling.tekniskFeilTekster}
      />
      {mappehandling.feil && (
        <Alert variant="error" size="small" className="mb-2">
          {mappehandling.feil}
        </Alert>
      )}
      {pdfNedlastingFeil && (
        <Alert variant="error" size="small" className="mb-2">
          {pdfNedlastingFeil}
        </Alert>
      )}

      {/* Alt på saken ligger i én rotmappe med saksnummeret som navn. I backend er dette
          rotnivået (mappe = null), så rotmappen kan ikke omdøpes, flyttes eller slettes. */}
      <ul aria-label="Dokumenter og filer" className="flex flex-col">
        <li
          className={`rounded-sm ${
            rotErSlippmål ? "bg-ax-bg-accent-soft outline-2 outline-ax-border-accent" : ""
          }`}
          {...slippProps(null)}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              fjernSlippmål();
            }
          }}
        >
          <button
            type="button"
            aria-expanded={rotÅpen}
            aria-controls={rotÅpen ? rotInnholdId : undefined}
            data-tre-rot
            onClick={() => settRotÅpen(!rotÅpen)}
            className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm py-[10px] text-left hover:bg-ax-bg-neutral-moderate-hover focus-visible:outline-2 focus-visible:outline-ax-border-focus"
          >
            <FolderIcon aria-hidden className="size-5 shrink-0 text-ax-icon-neutral" />
            <BodyShort as="span" weight="semibold" className="truncate">
              {`Sak ${sakId}`}
            </BodyShort>
            <BodyShort
              as="span"
              size="small"
              className="ml-auto shrink-0 pl-4 text-ax-text-neutral-subtle"
            >
              {antallFilerTekst(antallFilerITre(tre))}
            </BodyShort>
            <span className="shrink-0 pr-1" aria-hidden>
              {rotÅpen ? <ChevronUpIcon /> : <ChevronDownIcon />}
            </span>
          </button>
          {rotÅpen && (
            <ul
              id={rotInnholdId}
              aria-label={`Sak ${sakId}`}
              className="mb-2 ml-[9px] flex flex-col border-l-2 border-ax-border-neutral-subtle pl-3"
            >
              {tre.length === 0 && !lasterOpp ? (
                <li>
                  <Detail className="py-2 text-ax-text-neutral-subtle">
                    Ingen dokumenter eller filer ennå
                  </Detail>
                </li>
              ) : (
                renderNoder(tre, null)
              )}
              {dras && kanSlippe(dras, null) && (
                <li
                  className={`mt-2 rounded-sm border border-dashed px-3 py-2 ${
                    rotErSlippmål
                      ? "border-ax-border-accent bg-ax-bg-accent-soft"
                      : "border-ax-border-neutral-subtle"
                  }`}
                >
                  <Detail className="text-ax-text-neutral-subtle">
                    Slipp her for å flytte til Sak {sakId}
                  </Detail>
                </li>
              )}
            </ul>
          )}
        </li>
      </ul>

      {lasterOpp && (
        <div className="flex items-center gap-2 pt-2 text-ax-text-neutral-subtle">
          <Loader size="xsmall" aria-hidden />
          <span>Laster opp …</span>
        </div>
      )}

      {modal?.type === "gi-nytt-navn" && (
        <GiNyttNavnMappeModal
          sakId={sakId}
          sti={modal.sti}
          mapper={alleMapper}
          onClose={() => settModal(null)}
        />
      )}
      {modal?.type === "flytt" && (
        <FlyttTilMappeModal
          sakId={sakId}
          element={modal.element}
          mapper={alleMapper}
          onClose={() => settModal(null)}
        />
      )}
      {modal?.type === "gi-nytt-navn-fil" && (
        <OmdøpFilModal
          åpen
          filId={modal.fil.id}
          filnavn={modal.fil.filnavn}
          sakId={sakId}
          onClose={() => settModal(null)}
        />
      )}
      {filsletting.modaler}
      <SlettDokumentModal
        kandidat={sletting.kandidat}
        sletter={sletting.sletter}
        onBekreft={sletting.bekreft}
        onAvbryt={sletting.avbryt}
        feil={sletting.feil}
      />
    </div>
  );
}
