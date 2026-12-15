import { skalBrukeMockdata } from "~/config/env.server";
import type { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { httpMigreringKilde } from "./migrering-kilde-http.server";
import { mockMigreringKilde } from "./migrering-kilde-mock.server";
import type { SkalIkkeFlyttesSvar } from "./api.server";
import type {
  AlleredeFlyttetForhandsvisning,
  IkkeFlyttesBegrunnelse,
  MigreringFilter,
  MigreringLister,
} from "./types";

type MigreringBruker = Awaited<ReturnType<typeof hentInnloggetBruker>>;

export type TildelingsSvar = { ok: true } | { ok: false; feil: string };

type AlleredeFlyttetFeilstatus = 404 | 409 | "feil";
export type ForhandsvisAlleredeFlyttetSvar =
  | { ok: true; data: AlleredeFlyttetForhandsvisning }
  | { ok: false; status: AlleredeFlyttetFeilstatus };
export type MarkerAlleredeFlyttetSvar =
  | { ok: true }
  | { ok: false; status: AlleredeFlyttetFeilstatus };

/**
 * Seam mellom migreringssiden og der kandidatene kommer fra. Loader og action kjenner bare dette interfacet.
 * Reglene (hvem som ser hva, bare «Ikke startet» kan tildeles på nytt) hører hjemme bak seamen:
 * i backend for HTTP-adapteret, og gjenskapt i mock-adapteret for `local-mock` og `demo`.
 * Adapterne kaster `Response` ved avvist handling, slik loader og action gjør.
 */
export interface MigreringKilde {
  hentLister(args: {
    side: number;
    ikkeFlyttesSide: number;
    filter: MigreringFilter;
  }): Promise<MigreringLister>;
  tildel(args: {
    bruker: MigreringBruker;
    kandidatId: string;
    navIdent: string;
  }): Promise<TildelingsSvar>;
  forhandsvisAlleredeFlyttet(
    kandidatId: string,
    sakId: string,
  ): Promise<ForhandsvisAlleredeFlyttetSvar>;
  markerAlleredeFlyttet(kandidatId: string, sakId: string): Promise<MarkerAlleredeFlyttetSvar>;
  /** Markerer kandidaten som «Skal ikke flyttes», eller angrer når `begrunnelse` er `null`. */
  endreSkalIkkeFlyttes(
    kandidatId: string,
    begrunnelse: IkkeFlyttesBegrunnelse | null,
  ): Promise<SkalIkkeFlyttesSvar>;
}

/** Velges per forespørsel, siden mock-modus og miljø kan styres per kjøring (og i tester). */
export function velgMigreringKilde(request: Request): MigreringKilde {
  return skalBrukeMockdata ? mockMigreringKilde(request) : httpMigreringKilde(request);
}
