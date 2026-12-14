import { BodyShort, Link, Table, Tag } from "@navikt/ds-react";
import type { ReactNode } from "react";
import { Link as RouterLink, useNavigate } from "react-router";
import { AvkortetTag } from "~/komponenter/AvkortetTag";
import { sporHendelse } from "~/analytics/analytics";
import type { Tilbakemål } from "~/saker/tilbake";
import { STEG_FARGE, type StatusFarge } from "~/saker/visning";
import { formaterDato } from "~/utils/date-utils";
import { storFørsteBokstavPerOrd } from "~/utils/string-utils";
import { KolonneHeading, type Sorteringsretning } from "./KolonneHeading";
import { TagOverflow } from "./TagOverflow";

type SakslisteKolonne =
  | "saksid"
  | "navn"
  | "kategori"
  | "misbrukstype"
  | "status"
  | "steg"
  | "opprettet"
  | "oppdatert"
  | "saksbehandler";

export type SakslisteRad = {
  id: number;
  saksreferanse: string;
  detaljHref?: string;
  navn: string | null;
  kategori: string | null;
  misbrukstyper: string[];
  steg: string | null;
  status: string | null;
  /** Tag-farge for status. Mangler den, regnes saken som aktiv. */
  statusFarge?: StatusFarge;
  opprettet: string;
  oppdatert: string | null;
  saksbehandler: string | null;
};

export type SakslisteSortering = {
  kolonne: SakslisteKolonne | null;
  retning: Sorteringsretning | null;
  onSort: (kolonne: SakslisteKolonne) => void;
  sorterbare: SakslisteKolonne[];
};

type SakslisteProps = {
  rader: SakslisteRad[];
  kolonner?: SakslisteKolonne[];
  tomTekst: string;
  size?: "small" | "medium";
  renderRadHandling?: (rad: SakslisteRad) => ReactNode;
  /** Kalles én gang når brukeren åpner en sak, uansett om det er via lenke, klikk på raden eller tastatur. */
  onRadÅpnet?: (rad: SakslisteRad) => void;
  handlingKolonneTittel?: ReactNode;
  sortering?: SakslisteSortering;
  /** Opphav som følger med til saken, slik at sakens «tilbake»-knapp fører hit. */
  tilbake?: Tilbakemål;
  kolonneHeaderInnhold?: Partial<Record<SakslisteKolonne, ReactNode>>;
  kolonneHeaderProps?: Partial<
    Record<
      SakslisteKolonne,
      { className?: string; "aria-sort"?: "ascending" | "descending" | "none" }
    >
  >;
};

const standardKolonner: SakslisteKolonne[] = [
  "saksid",
  "navn",
  "kategori",
  "misbrukstype",
  "steg",
  "status",
  "opprettet",
  "oppdatert",
];

const standardTitler: Record<SakslisteKolonne, string> = {
  saksid: "Saksnummer",
  navn: "Navn",
  kategori: "Kategori",
  misbrukstype: "Misbrukstype",
  status: "Status",
  steg: "Steg",
  opprettet: "Opprettet",
  oppdatert: "Oppdatert",
  saksbehandler: "Saksbehandler",
};

/**
 * Sjekker om en klikk-/tastatur-hendelse på raden stammer fra et interaktivt
 * element inni raden (lenke, knapp o.l.), slik at rad-navigasjonen ikke også
 * trigges i tillegg til elementets egen handling (f.eks. «Tildel»-knappen).
 *
 * Merk: bruker IKKE `event.target !== event.currentTarget`, siden museklikk på
 * en hvilken som helst celle (f.eks. en `<td>` eller tekst inni den) også ville
 * gitt et target ulikt raden selv — det ville i praksis slått av all
 * klikk-navigasjon i raden, ikke bare for interaktive elementer.
 */
function kommerFraInteraktivtElement(event: { target: EventTarget }): boolean {
  const target = event.target as HTMLElement;
  return target.closest("a, button, input, select, textarea, [role='button']") !== null;
}

export function Saksliste({
  rader,
  kolonner = standardKolonner,
  tomTekst,
  size = "medium",
  renderRadHandling,
  onRadÅpnet,
  handlingKolonneTittel,
  sortering,
  tilbake,
  kolonneHeaderInnhold,
  kolonneHeaderProps,
}: SakslisteProps) {
  const navigate = useNavigate();
  const lenkeState = tilbake ? { tilbake } : undefined;
  const antallKolonner = kolonner.length + (renderRadHandling ? 1 : 0);

  return (
    <Table size={size} stickyHeader>
      <Table.Header>
        <Table.Row>
          {kolonner.map((kolonne) => (
            <Table.HeaderCell
              key={kolonne}
              scope="col"
              {...hentHeaderCellProps(kolonne, sortering, kolonneHeaderProps)}
            >
              {kolonneHeaderInnhold?.[kolonne] ?? hentHeaderInnhold(kolonne, sortering)}
            </Table.HeaderCell>
          ))}
          {renderRadHandling ? (
            <Table.HeaderCell scope="col">
              {handlingKolonneTittel ?? <span className="sr-only">Handling</span>}
            </Table.HeaderCell>
          ) : null}
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {rader.length === 0 ? (
          <Table.Row>
            <Table.DataCell colSpan={antallKolonner}>
              <BodyShort className="text-ax-text-neutral-subtle">{tomTekst}</BodyShort>
            </Table.DataCell>
          </Table.Row>
        ) : (
          rader.map((rad) => {
            const registrerÅpning = () => {
              sporHendelse("sak åpnet");
              onRadÅpnet?.(rad);
            };
            const gåTilRad = rad.detaljHref
              ? () => {
                  registrerÅpning();
                  navigate(rad.detaljHref ?? "", { state: lenkeState });
                }
              : undefined;

            return (
              <Table.Row
                key={rad.id}
                onClick={
                  gåTilRad
                    ? (event) => {
                        if (kommerFraInteraktivtElement(event)) {
                          return;
                        }

                        gåTilRad();
                      }
                    : undefined
                }
                onKeyDown={
                  gåTilRad
                    ? (event) => {
                        if (kommerFraInteraktivtElement(event)) {
                          return;
                        }

                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          gåTilRad();
                        }
                      }
                    : undefined
                }
                tabIndex={gåTilRad ? 0 : undefined}
                className={rad.detaljHref ? "cursor-pointer" : undefined}
              >
                {kolonner.map((kolonne) => (
                  <Table.DataCell key={kolonne}>
                    {renderCelle(rad, kolonne, lenkeState, registrerÅpning)}
                  </Table.DataCell>
                ))}
                {renderRadHandling ? (
                  <Table.DataCell>{renderRadHandling(rad)}</Table.DataCell>
                ) : null}
              </Table.Row>
            );
          })
        )}
      </Table.Body>
    </Table>
  );
}

function renderCelle(
  rad: SakslisteRad,
  kolonne: SakslisteKolonne,
  lenkeState?: { tilbake: Tilbakemål },
  onLenkeKlikk?: () => void,
) {
  switch (kolonne) {
    case "saksid":
      return rad.detaljHref ? (
        <Link as={RouterLink} to={rad.detaljHref} state={lenkeState} onClick={onLenkeKlikk}>
          {rad.saksreferanse}
        </Link>
      ) : (
        <BodyShort size="small">{rad.saksreferanse}</BodyShort>
      );
    case "navn":
      return (
        <BodyShort size="small" truncate className="max-w-48">
          {rad.navn ? storFørsteBokstavPerOrd(rad.navn) : "–"}
        </BodyShort>
      );
    case "kategori":
      return rad.kategori ? (
        <Tag
          variant="outline"
          data-color="info"
          size="small"
          className="whitespace-nowrap shrink-0"
        >
          {rad.kategori}
        </Tag>
      ) : (
        <BodyShort size="small">–</BodyShort>
      );
    case "misbrukstype":
      return (
        <TagOverflow tags={rad.misbrukstyper} tomInnhold={<BodyShort size="small">–</BodyShort>} />
      );
    case "status":
      return rad.status ? (
        <AvkortetTag
          variant="outline"
          data-color={rad.statusFarge ?? "success"}
          size="small"
          className="max-w-48"
        >
          {rad.status}
        </AvkortetTag>
      ) : (
        <BodyShort size="small">–</BodyShort>
      );
    case "steg":
      return rad.steg ? (
        <AvkortetTag variant="outline" data-color={STEG_FARGE} size="small" className="max-w-48">
          {rad.steg}
        </AvkortetTag>
      ) : (
        <BodyShort size="small">–</BodyShort>
      );
    case "opprettet":
      return <BodyShort size="small">{formaterDato(rad.opprettet)}</BodyShort>;
    case "oppdatert":
      return <BodyShort size="small">{formaterDato(rad.oppdatert ?? rad.opprettet)}</BodyShort>;
    case "saksbehandler":
      return (
        <BodyShort size="small">
          {rad.saksbehandler ? storFørsteBokstavPerOrd(rad.saksbehandler) : "–"}
        </BodyShort>
      );
  }
}

function hentHeaderInnhold(kolonne: SakslisteKolonne, sortering?: SakslisteSortering): ReactNode {
  const tittel = standardTitler[kolonne];

  if (!sortering) {
    return <KolonneHeading tittel={tittel} />;
  }

  const erSorterbar = sortering.sorterbare.includes(kolonne);
  if (!erSorterbar) {
    return <KolonneHeading tittel={tittel} />;
  }

  return (
    <KolonneHeading
      tittel={tittel}
      sortering={{
        aktiv: sortering.kolonne === kolonne,
        retning: sortering.kolonne === kolonne ? sortering.retning : null,
        onSort: () => sortering.onSort(kolonne),
      }}
    />
  );
}

function hentHeaderCellProps(
  kolonne: SakslisteKolonne,
  sortering?: SakslisteSortering,
  kolonneHeaderProps?: SakslisteProps["kolonneHeaderProps"],
) {
  const ekstraProps = kolonneHeaderProps?.[kolonne];

  if (!sortering || !sortering.sorterbare.includes(kolonne)) {
    return ekstraProps;
  }

  const ariaSortVerdi: "ascending" | "descending" | "none" =
    sortering.kolonne === kolonne && sortering.retning
      ? sortering.retning === "stigende"
        ? "ascending"
        : "descending"
      : "none";

  return { ...ekstraProps, "aria-sort": ariaSortVerdi };
}
