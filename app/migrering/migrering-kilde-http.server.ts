import { z } from "zod";
import { data } from "react-router";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { getBackendOboToken } from "~/auth/access-token";
import { erUtloggetFeil, kastHvisUtlogget } from "~/auth/session-utløpt.server";
import { BACKEND_API_URL, env } from "~/config/env.server";
import { logger } from "~/logging/logging";
import { sti } from "~/saker/sti-param.server";
import {
  endreSkalIkkeFlyttes,
  hentMigreringsAnsatte,
  hentMigreringsliste,
  hentMigreringsMottakere,
  tildelMigreringskandidat,
  type Migreringsfilter,
  type Migreringsvisning,
} from "./api.server";
import type { MigreringKilde } from "./migrering-kilde.server";
import { migreringErÅpen } from "./miljo";
import {
  INGEN_MOTTAKERE,
  MIGRERING_SIDESTORRELSE,
  type AlleredeFlyttetForhandsvisning,
  type MigreringAnsatt,
  type MigreringMottakere,
  type MigreringSide,
} from "./types";

const TOM_SIDE: MigreringSide = { kandidater: [], side: 1, totalSider: 0, totalAntall: 0 };

const forhandsvisningSchema = z.object({
  sakId: z.number(),
  navn: z.string().nullable(),
  personIdent: z.string(),
  opprettet: z.string(),
  nyOpprettet: z.string().nullable(),
  legacyPid: z.string().nullable(),
  nyLegacyPid: z.string(),
});

async function kallAlleredeFlyttet(
  request: Request,
  kandidatId: string,
  sakId: string,
  metode: "GET" | "POST",
): Promise<Response> {
  if (!BACKEND_API_URL) throw new Error("Mangler lokal backend-url for migreringslisten.");
  const token = await getBackendOboToken(request);
  const path =
    metode === "GET"
      ? sti`/api/v1/migrering/kandidater/${kandidatId}/allerede-flyttet/${sakId}`
      : sti`/api/v1/migrering/kandidater/${kandidatId}/allerede-flyttet`;
  const url = `${BACKEND_API_URL}${path}`;
  return fetch(url, {
    method: metode,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(metode === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    ...(metode === "POST" ? { body: JSON.stringify({ sakId: Number(sakId) }) } : {}),
  });
}

function feilstatus(response: Response, operasjon: string): 404 | 409 | "feil" {
  kastHvisUtlogget(response);
  if (response.status >= 500) throw response;
  // 404 og 409 er forventede svar når saksbehandleren velger en sak som ikke finnes eller er koblet fra før.
  // Modalen viser en melding for dem, så de er ikke tekniske feil.
  if (response.status === 404 || response.status === 409) {
    logger.info(`Kunne ikke ${operasjon} som allerede flyttet`, { status: response.status });
    return response.status;
  }
  logger.error(`Kunne ikke ${operasjon} som allerede flyttet`, { status: response.status });
  return "feil";
}

/** Henter én side. Hvis siden er forbi siste side (for eksempel etter at saker er flyttet), vises siste side. */
async function hentListe(
  request: Request,
  visning: Migreringsvisning,
  side: number,
  filter: Migreringsfilter,
): Promise<{ side: MigreringSide; utilgjengelig: boolean }> {
  try {
    let liste = await hentMigreringsliste(request, visning, side, MIGRERING_SIDESTORRELSE, filter);
    if (liste.totalSider > 0 && side > liste.totalSider) {
      liste = await hentMigreringsliste(
        request,
        visning,
        liste.totalSider,
        MIGRERING_SIDESTORRELSE,
        filter,
      );
    }
    return {
      side: {
        kandidater: liste.kandidater,
        side: liste.side,
        totalSider: liste.totalSider,
        totalAntall: liste.totalAntall,
      },
      utilgjengelig: liste.utilgjengelig,
    };
  } catch (feil) {
    // Utløpt sesjon (401) skal bevares. Alle andre feil gir tom liste og en kort feilmelding.
    if (erUtloggetFeil(feil)) throw feil;
    logger.error("Kunne ikke hente migreringsliste, viser tom liste", { visning });
    return { side: TOM_SIDE, utilgjengelig: true };
  }
}

async function hentAnsatteValg(request: Request): Promise<MigreringAnsatt[] | null> {
  try {
    return await hentMigreringsAnsatte(request);
  } catch (feil) {
    if (erUtloggetFeil(feil)) throw feil;
    logger.error("Kunne ikke hente ansatte til filter og tildeling");
    return null;
  }
}

async function hentMottakerValg(request: Request): Promise<MigreringMottakere | null> {
  try {
    return await hentMigreringsMottakere(request);
  } catch (feil) {
    if (erUtloggetFeil(feil)) throw feil;
    logger.error("Kunne ikke hente mottakere til tildeling");
    return null;
  }
}

/** Åpne miljøer kaller det beskyttede migrerings-API-et. */
export function httpMigreringKilde(request: Request): MigreringKilde {
  return {
    async hentLister({ side, ikkeFlyttesSide, filter }) {
      if (!migreringErÅpen(env.ENVIRONMENT)) {
        throw new Response("Migreringslisten er ikke tilgjengelig", { status: 404 });
      }
      const bruker = await hentInnloggetBruker({ request });
      const backendFilter: Migreringsfilter = filter;
      // Uavhengige, potensielt trege kall: hent parallelt så svartiden ikke blir summen.
      const visning = bruker.erLeder ? "ALLE" : "MINE";
      const ikkeFlyttesFilter: Migreringsfilter = bruker.erLeder
        ? { ...backendFilter, status: ["SKAL_IKKE_FLYTTES"] }
        : { status: ["SKAL_IKKE_FLYTTES"] };
      const [liste, skalIkkeFlyttes, ansatteValg, mottakerValg] = await Promise.all([
        bruker.erLeder
          ? hentListe(request, "ALLE", side, backendFilter)
          : hentListe(request, "MINE", side, { status: filter.status }),
        hentListe(request, visning, ikkeFlyttesSide, ikkeFlyttesFilter),
        bruker.erLeder ? hentAnsatteValg(request) : Promise.resolve([]),
        bruker.erLeder ? hentMottakerValg(request) : Promise.resolve(INGEN_MOTTAKERE),
      ]);
      return {
        liste: liste.side,
        skalIkkeFlyttes: skalIkkeFlyttes.side,
        ansatteValg: ansatteValg ?? [],
        mottakerValg: mottakerValg ?? INGEN_MOTTAKERE,
        filter,
        erLeder: bruker.erLeder,
        egenNavIdent: bruker.navIdent,
        utilgjengelig:
          liste.utilgjengelig ||
          skalIkkeFlyttes.utilgjengelig ||
          ansatteValg === null ||
          mottakerValg === null,
      };
    },

    async tildel({ kandidatId, navIdent }) {
      if (!migreringErÅpen(env.ENVIRONMENT)) {
        throw data("Endring av tildeling er ikke tilgjengelig", { status: 404 });
      }
      try {
        await tildelMigreringskandidat(request, kandidatId, navIdent);
        return { ok: true };
      } catch (feil) {
        if (erUtloggetFeil(feil)) throw feil;
        if (feil instanceof Response && feil.status === 409) {
          return {
            ok: false,
            feil: "Saken er allerede påbegynt og kan ikke flyttes til en annen.",
          };
        }
        if (feil instanceof Response && (feil.status === 404 || feil.status === 403)) {
          return {
            ok: false,
            feil: "Du kan ikke tildele denne saken til den valgte saksbehandleren.",
          };
        }
        throw feil;
      }
    },

    async forhandsvisAlleredeFlyttet(
      kandidatId: string,
      sakId: string,
    ): Promise<
      { ok: true; data: AlleredeFlyttetForhandsvisning } | { ok: false; status: 404 | 409 | "feil" }
    > {
      if (!migreringErÅpen(env.ENVIRONMENT)) {
        return { ok: false, status: 404 };
      }
      const response = await kallAlleredeFlyttet(request, kandidatId, sakId, "GET");
      if (!response.ok) return { ok: false, status: feilstatus(response, "forhåndsvise sak") };
      const parsed = forhandsvisningSchema.safeParse(await response.json());
      if (!parsed.success) {
        logger.error("Ugyldig svar fra allerede-flyttet-API");
        return { ok: false, status: "feil" };
      }
      return { ok: true, data: parsed.data };
    },

    async markerAlleredeFlyttet(
      kandidatId: string,
      sakId: string,
    ): Promise<{ ok: true } | { ok: false; status: 404 | 409 | "feil" }> {
      if (!migreringErÅpen(env.ENVIRONMENT)) {
        return { ok: false, status: 404 };
      }
      const response = await kallAlleredeFlyttet(request, kandidatId, sakId, "POST");
      if (!response.ok) return { ok: false, status: feilstatus(response, "markere sak") };
      return { ok: true };
    },

    async endreSkalIkkeFlyttes(kandidatId, begrunnelse) {
      if (!migreringErÅpen(env.ENVIRONMENT)) {
        return { ok: false, status: 404 };
      }
      return endreSkalIkkeFlyttes(request, kandidatId, begrunnelse);
    },
  };
}
