import { Heading, HStack, Pagination, VStack } from "@navikt/ds-react";
import { useLoaderData, useSearchParams } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { skalBrukeMockdata } from "~/config/env.server";
import { hentKontrollsaker } from "~/fordeling/api.server";
import { parseMultiValueParam } from "~/filtre/parseMultiValueParam";
import { MiljøtilpassetTittel } from "~/layout/MiljøtilpassetTittel";
import { mapKontrollsakTilSakslisteRad } from "~/saker/saksliste/adaptere";
import { AntallTreffEtikett } from "~/saker/saksliste/AntallTreffEtikett";
import { Saksliste } from "~/saker/saksliste/Saksliste";
import {
  erSorterbarSakskolonne,
  SAKSLISTE_OPPSETT,
  SORTERBARE_SAKSKOLONNER,
  STANDARD_SAKSSORTERING,
  standardRetningForKolonne,
} from "~/saker/saksliste/oppsett";
import { BackendUtilgjengeligMelding } from "~/komponenter/BackendUtilgjengeligMelding";
import { RouteConfig } from "~/routeConfig";
import { hentAlleSaker } from "~/saker/mock-alle-saker.server";
import { ANTALL_PER_SIDE as RADER_PER_SIDE, paginerElementer } from "~/utils/paginering";
import * as backendApi from "~/saker/api.server";
import { mockSaksbehandlerDetaljer } from "~/saker/mock-saksbehandlere.server";
import type { KontrollsakResponse } from "~/saker/types.backend";
import { useKodeverk } from "~/kodeverk/useKodeverk";
import { ALLE_STEG, parseSteg } from "~/saker/steg";
import { formaterSteg } from "~/saker/visning";
import type { Route } from "./+types/AlleSakerSide.route";
import {
  type AlleSakerKolonne,
  filtrerSaker,
  normaliserFilterVerdier,
  type Sorteringsretning,
  sorteringskolonner,
  sorterSaker,
} from "./saker-utils";
import { Filtre } from "./Filtre";
import { ANSVARLIG_MEG, parseAlderOgAnsvarlig } from "./aldersfilter";
import { parseStatusfilter, STATUSFILTER_VALG, tilBackendStatusfilter } from "./statusfilter";
import { hentParEllerUtilgjengelig } from "~/utils/backend-utilgjengelig.server";
import { ResponsivtSidepanel } from "~/layout/ResponsivtSidepanel";

const STANDARD_KOLONNE = STANDARD_SAKSSORTERING.kolonne;
const STANDARD_RETNING = STANDARD_SAKSSORTERING.retning;

/** Tabellen med saker er bred, så siden ber layouten om å slippe maks-bredden
 * for å unngå unødvendig horisontal scroll på brede skjermer. */
export const handle = { bredPageBlock: true };

/** Mapping fra frontend-sorteringskolonne til backend API-feltnavn. */
const BACKEND_SORT_FELT: Partial<Record<AlleSakerKolonne, string>> = {
  saksid: "id",
  opprettet: "opprettet",
  oppdatert: "oppdatert",
  status: "status",
  steg: "steg",
  kategori: "kategori",
};

function lagSorteringParam(
  kolonne: AlleSakerKolonne,
  retning: Sorteringsretning,
): string | undefined {
  const felt = BACKEND_SORT_FELT[kolonne];
  if (!felt) return undefined;
  return `${felt},${retning.toUpperCase()}`;
}

export async function loader({ request }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const side = Math.max(1, Number.parseInt(url.searchParams.get("side") ?? "1", 10) || 1);
  const sorterKolonne = parseKolonne(url.searchParams.get("sorter"));
  const sorterRetning = parseRetning(url.searchParams.get("retning"));

  const filterEnhet = normaliserFilterVerdier(parseMultiValueParam(url.searchParams, "enhet"));
  const filterSaksbehandler = url.searchParams.get("saksbehandler") ?? undefined;
  const filterKategori = normaliserFilterVerdier(
    parseMultiValueParam(url.searchParams, "kategori"),
  );
  const filterMisbrukstype = normaliserFilterVerdier(
    parseMultiValueParam(url.searchParams, "misbrukstype"),
  );
  const filterMerking = normaliserFilterVerdier(parseMultiValueParam(url.searchParams, "merking"));
  const filterSteg = parseSteg(
    normaliserFilterVerdier(parseMultiValueParam(url.searchParams, "steg")),
  );
  const filterStatus = parseStatusfilter(parseMultiValueParam(url.searchParams, "status"));
  const { aldersvarsel, ansvarligMeg } = parseAlderOgAnsvarlig(url.searchParams);

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    const kallResultat = await hentParEllerUtilgjengelig(
      hentKontrollsaker({
        token,
        page: side,
        size: RADER_PER_SIDE,
        ansvarligNavIdent: filterSaksbehandler,
        ansvarlig: ansvarligMeg ? ANSVARLIG_MEG : undefined,
        aldersvarsel,
        kategori: filterKategori.length > 0 ? filterKategori : undefined,
        misbruktype: filterMisbrukstype.length > 0 ? filterMisbrukstype : undefined,
        merking: filterMerking.length > 0 ? filterMerking : undefined,
        enhet: filterEnhet.length > 0 ? filterEnhet : undefined,
        steg: filterSteg.length > 0 ? filterSteg : undefined,
        ...tilBackendStatusfilter(filterStatus),
        sortering: lagSorteringParam(sorterKolonne, sorterRetning),
      }),
      backendApi.hentSaksbehandlere(token),
    );
    if (kallResultat.saksdataUtilgjengelig) {
      return {
        rader: [],
        aktivSide: side,
        totalSider: 0,
        totalAntall: 0,
        sorteringskolonne: sorterKolonne,
        sorteringsretning: sorterRetning,
        filterAlternativer: { saksbehandler: [] },
        saksdataUtilgjengelig: true,
      };
    } else {
      const [resultat, saksbehandlere] = kallResultat.resultater;
      return {
        rader: resultat.items.map((sak) => mapKontrollsakTilSakslisteRad(sak)),
        aktivSide: resultat.page,
        totalSider: resultat.totalPages,
        totalAntall: resultat.totalItems,
        sorteringskolonne: sorterKolonne,
        sorteringsretning: sorterRetning,
        filterAlternativer: {
          saksbehandler: saksbehandlere.map((sb) => ({ label: sb.navn, value: sb.navIdent })),
        },
        saksdataUtilgjengelig: false,
      };
    }
  }

  // Mock-sti: lokal filtrering, sortering og paginering
  const alleSaker: KontrollsakResponse[] = hentAlleSaker(request);
  // «Meg» slås opp på serveren, aldri fra URL-en, som mot backend.
  const megIdent = ansvarligMeg ? (await hentInnloggetBruker({ request })).navIdent : undefined;

  const filtrerteSaker = filtrerSaker(alleSaker, {
    enhet: filterEnhet,
    saksbehandler: megIdent ? [megIdent] : filterSaksbehandler ? [filterSaksbehandler] : [],
    kategori: filterKategori,
    misbrukstype: filterMisbrukstype,
    merking: filterMerking,
    steg: filterSteg,
    status: filterStatus,
    aldersvarsel,
  });

  const sorterteSaker = sorterSaker(filtrerteSaker, sorterKolonne, sorterRetning);
  const { elementer, aktivSide, totalSider } = paginerElementer(
    sorterteSaker,
    side,
    RADER_PER_SIDE,
  );

  return {
    rader: elementer.map((sak) => mapKontrollsakTilSakslisteRad(sak)),
    aktivSide,
    totalSider,
    totalAntall: filtrerteSaker.length,
    sorteringskolonne: sorterKolonne,
    sorteringsretning: sorterRetning,
    filterAlternativer: {
      saksbehandler: mockSaksbehandlerDetaljer.map((sb) => ({
        label: sb.navn,
        value: sb.navIdent,
      })),
    },
    saksdataUtilgjengelig: false,
  };
}

export default function AlleSakerSide() {
  const {
    rader,
    aktivSide,
    totalSider,
    totalAntall,
    sorteringskolonne,
    sorteringsretning,
    filterAlternativer,
    saksdataUtilgjengelig,
  } = useLoaderData<typeof loader>();
  const { merker, kategorier, misbrukstyper, enheter } = useKodeverk();

  const enhetAlternativer = enheter.map((e) => ({ label: e.beskrivelse, value: e.kode }));
  const kategoriAlternativer = kategorier.map((k) => ({ label: k.beskrivelse, value: k.kode }));
  const misbrukstypeAlternativer = misbrukstyper.map((m) => ({
    label: m.beskrivelse,
    value: m.kode,
    kategori: m.kategori,
  }));

  const [searchParams, setSearchParams] = useSearchParams();

  // Ingen av disse filterparametrene er satt i utgangspunktet — dukker en av dem
  // opp, er det brukeren som har filtrert ned utvalget.
  const filterParametere = [
    "enhet",
    "saksbehandler",
    "kategori",
    "misbrukstype",
    "merking",
    "steg",
    "status",
    "aldersvarsel",
    "ansvarlig",
  ];
  const antallAktiveFiltre = filterParametere.reduce(
    (antall, nøkkel) =>
      antall + searchParams.getAll(nøkkel).filter((verdi) => verdi.trim() !== "").length,
    0,
  );
  const harAktiveFiltre = antallAktiveFiltre > 0;
  const tomTekst = harAktiveFiltre ? "Endre filtrering for å finne saker" : "Ingen saker funnet.";

  function gåTilSide(side: number) {
    setSearchParams((forrige) => {
      const neste = new URLSearchParams(forrige);
      neste.set("side", String(side));
      return neste;
    });
  }

  function sorterPåKolonne(kolonne: AlleSakerKolonne) {
    setSearchParams((forrige) => {
      const neste = new URLSearchParams(forrige);
      const nesteRetning: Sorteringsretning =
        sorteringskolonne === kolonne
          ? sorteringsretning === "asc"
            ? "desc"
            : "asc"
          : standardRetningForKolonne(kolonne);

      neste.set("sorter", kolonne);
      neste.set("retning", nesteRetning);
      neste.delete("side");
      return neste;
    });
  }

  return (
    <>
      <MiljøtilpassetTittel>Alle saker – Watson Sak</MiljøtilpassetTittel>
      <VStack gap="space-12" className="mt-4 mb-8">
        <Heading level="1" size="large">
          Alle saker
        </Heading>

        {saksdataUtilgjengelig ? (
          <BackendUtilgjengeligMelding />
        ) : (
          <section aria-label="Saker">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-8">
              <ResponsivtSidepanel
                tittel="Filtrer saker"
                knappetekst="Filtre"
                antallAktive={antallAktiveFiltre}
                inlineElement="aside"
                aria-label="Filtrer saker"
                className="xl:order-last xl:w-56 xl:shrink-0"
              >
                <Filtre
                  alternativer={{
                    ...filterAlternativer,
                    enhet: enhetAlternativer,
                    kategori: kategoriAlternativer,
                    misbrukstype: misbrukstypeAlternativer,
                    merking: merker,
                    steg: [...ALLE_STEG, "AVSLUTTET" as const].map((s) => ({
                      label: formaterSteg(s),
                      value: s,
                    })),
                    status: STATUSFILTER_VALG,
                  }}
                />
              </ResponsivtSidepanel>

              <div className="min-w-0 flex-1 xl:order-first">
                <AntallTreffEtikett antall={totalAntall} />
                <div className="overflow-x-auto [&_table]:w-full">
                  <Saksliste
                    {...SAKSLISTE_OPPSETT}
                    rader={rader}
                    tomTekst={tomTekst}
                    tilbake={{ to: RouteConfig.ALLE_SAKER, label: "Alle saker" }}
                    sortering={{
                      kolonne: sorteringskolonne,
                      retning: sorteringsretning === "asc" ? "stigende" : "synkende",
                      onSort: (kolonne) => {
                        if (erSorterbarSakskolonne(kolonne)) sorterPåKolonne(kolonne);
                      },
                      sorterbare: SORTERBARE_SAKSKOLONNER,
                    }}
                  />
                </div>

                {totalSider > 1 && (
                  <HStack justify="center" className="mt-6">
                    <Pagination
                      page={aktivSide}
                      onPageChange={gåTilSide}
                      count={totalSider}
                      size="small"
                    />
                  </HStack>
                )}
              </div>
            </div>
          </section>
        )}
      </VStack>
    </>
  );
}

// ─── Hjelpefunksjoner ───────────────────────────────────────────────────────

function parseKolonne(verdi: string | null): AlleSakerKolonne {
  const kolonne = verdi as AlleSakerKolonne;
  // Kun kolonner med backend-støtte er gyldige sorteringsvalg
  if (sorteringskolonner.includes(kolonne) && kolonne in BACKEND_SORT_FELT) {
    return kolonne;
  }
  return STANDARD_KOLONNE;
}

function parseRetning(verdi: string | null): Sorteringsretning {
  return verdi === "asc" || verdi === "desc" ? verdi : STANDARD_RETNING;
}
