import { parseSakId, parseUuid } from "~/saker/sti-param.server";
import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { tekniskFeilSvar } from "~/feilhåndtering/teknisk-feil.server";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { skalBrukeMockdata } from "~/config/env.server";
import * as backendApi from "~/saker/api.server";
import { leggTilHendelse } from "~/saker/historikk/mock-data.server";
import { hentSakstilgangFraMock } from "~/saker/tilgang.server";
import {
  omdøpFil as omdøpFilMock,
  slettFil as slettFilMock,
  hentFilInnhold as hentFilInnholdMock,
} from "./mock-data-filer.server";
import { filnavnSchema } from "./filnavn-utils";
import { filtrerFilrespons, skalTvingeNedlasting } from "~/sikkerhet/filnedlasting.server";

/**
 * Resource route for én enkelt fil på en sak.
 *
 * - GET: streamer filinnhold direkte fra backend (ingen signert URL).
 * - PATCH: endrer navnedelen til filen (se `kanLasteOppFiler` i `sakstilgang.ts`).
 * - DELETE: sletter filen (se `kanEndreSak` i `sakstilgang.ts`).
 *
 * Backend håndhever reglene. Mocksporet speiler dem.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const sakId = parseSakId(params.sakId);
  const filId = parseUuid(params.filId, "filId");
  const tvingNedlasting = skalTvingeNedlasting(request);

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    return await backendApi.lastNedFil(token, sakId, filId, { tvingNedlasting });
  }

  return filtrerFilrespons(await hentFilInnholdMock(request, sakId, filId), { tvingNedlasting });
}

export async function action({ request, params }: ActionFunctionArgs) {
  const sakId = parseSakId(params.sakId);
  const filId = parseUuid(params.filId, "filId");

  if (request.method !== "DELETE" && request.method !== "PATCH") {
    throw data("Metoden støttes ikke", { status: 405 });
  }

  let nyttNavn: string | undefined;
  if (request.method === "PATCH") {
    const body: unknown = await request.json().catch(() => null);
    const resultat = filnavnSchema.safeParse(
      body && typeof body === "object" && "navn" in body ? body.navn : undefined,
    );
    if (!resultat.success) {
      return data(
        { ok: false as const, melding: resultat.error.issues[0]?.message ?? "Ugyldig filnavn" },
        { status: 400 },
      );
    }
    nyttNavn = resultat.data;
  }

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    if (request.method === "PATCH" && nyttNavn !== undefined) {
      try {
        const fil = await backendApi.omdøpFil(token, sakId, filId, nyttNavn);
        return { ok: true as const, fil };
      } catch (feil) {
        if (
          feil instanceof backendApi.BackendFeilException &&
          (feil.status === 400 || feil.status === 404 || feil.status === 409)
        ) {
          return data({ ok: false as const, melding: feil.message }, { status: feil.status });
        }
        return tekniskFeilSvar(feil, { kontekst: "endre filnavn", sakId, request });
      }
    }

    // Tilgang håndheves av backend.
    try {
      await backendApi.slettFil(token, sakId, filId);
    } catch (feil) {
      if (feil instanceof backendApi.FilIBrukFeilException) {
        // Filen er satt inn som bilde i minst ett dokument — returner (ikke kast)
        // slik at fetcher.data kan vise en forklarende dialog i stedet for en 500-side.
        return data(
          { ok: false as const, dokumenter: feil.dokumenter, melding: feil.message },
          { status: 409 },
        );
      }
      return tekniskFeilSvar(feil, { kontekst: "slette fil", sakId, request });
    }
    return { ok: true as const };
  }

  const tilgang = await hentSakstilgangFraMock(request, sakId);
  if (!tilgang) {
    throw data("Sak ikke funnet", { status: 404 });
  }

  const innlogget = await hentInnloggetBruker({ request });
  const harTilgang = request.method === "PATCH" ? tilgang.kanLasteOppFiler : tilgang.kanEndreFiler;
  if (!harTilgang) {
    throw data("Ingen tilgang til å endre eller slette vedlegg", { status: 403 });
  }

  if (request.method === "PATCH" && nyttNavn !== undefined) {
    const omdøpt = omdøpFilMock(request, String(tilgang.sak.id), filId, nyttNavn);
    if (!omdøpt) {
      return data(
        { ok: false as const, melding: "Filen finnes ikke lenger eller er arkivert" },
        { status: 404 },
      );
    }
    leggTilHendelse(request, tilgang.sak, "FIL_OMDØPT", undefined, {
      opprettetAvNavn: innlogget.name,
    });
    return { ok: true as const, fil: omdøpt };
  }

  const slettet = slettFilMock(request, String(tilgang.sak.id), filId);
  if (!slettet) {
    throw data("Fil ikke funnet", { status: 404 });
  }

  leggTilHendelse(request, tilgang.sak, "FIL_SLETTET", undefined, {
    filnavn: slettet.filnavn,
    opprettetAvNavn: innlogget.name,
  });

  return { ok: true as const };
}
