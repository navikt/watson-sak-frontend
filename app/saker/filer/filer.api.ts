import { data, type ActionFunctionArgs, type LoaderFunctionArgs } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { skalBrukeMockdata } from "~/config/env.server";
import * as backendApi from "~/saker/api.server";
import { BackendFeilException } from "~/saker/api.server";
import { leggTilHendelse } from "~/saker/historikk/mock-data.server";
import { hentStegbaserteSaksregler } from "~/saker/stegregler";
import { hentSakstilgangFraMock } from "~/saker/tilgang.server";
import { parseSakId } from "~/saker/sti-param.server";
import { tekniskFeilSvar } from "~/feilhåndtering/teknisk-feil.server";
import { hentFilerForSak, leggTilFil } from "./mock-data-filer.server";

/**
 * Resource route for vedlegg (filer) på en sak.
 *
 * - GET: lister alle vedlegg på saken. Brukes bl.a. av «sett inn bilde»-velgeren i
 *   dokumenteditoren for å finne tidligere opplastede bilder.
 * - POST: laster opp en fil til backend (GCS) og returnerer FilResponse.
 *   Ved kjente brukerfeil (virus, ClamAV nede) returneres { message } slik at
 *   VedleggSeksjon kan vise feilen inline uten å gå til error boundary.
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const sakReferanse = parseSakId(params.sakId);

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    try {
      return await backendApi.hentFiler(token, sakReferanse);
    } catch (feil) {
      if (feil instanceof BackendFeilException) {
        const melding = feil.status < 500 ? feil.message : "Kunne ikke hente filer.";
        throw data(melding, { status: feil.status });
      }
      throw feil;
    }
  }

  const tilgang = await hentSakstilgangFraMock(request, sakReferanse);
  if (!tilgang) {
    throw data("Sak ikke funnet", { status: 404 });
  }
  if (!tilgang.kanSeFiler) {
    throw data("Ingen tilgang til denne saken", { status: 403 });
  }

  return hentFilerForSak(request, String(tilgang.sak.id));
}

export async function action({ request, params }: ActionFunctionArgs) {
  const sakReferanse = parseSakId(params.sakId);

  if (request.method !== "POST") {
    throw data("Metoden støttes ikke", { status: 405 });
  }

  const formData = await request.formData();
  const lastetOppFraDokument = formData.get("lastetOppFraDokument") === "true";
  // Flere filer sendes som gjentatte «fil»-felt. Svaret er siste opplastede fil.
  const filer = formData.getAll("fil").filter((fil): fil is File => fil instanceof File);
  // Returneres som { message } (ikke kastet) slik at feilen vises inline i filområdet
  // i stedet for å havne i error boundary.
  if (filer.length === 0) {
    return data({ message: "Velg en fil som skal lastes opp." }, { status: 400 });
  }
  const tomFil = filer.find((fil) => fil.size === 0);
  if (tomFil) {
    const melding =
      filer.length === 1
        ? "Filen er tom og kan ikke lastes opp."
        : `Filen ${tomFil.name} er tom. Ingen filer ble lastet opp.`;
    return data({ message: melding }, { status: 400 });
  }

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    let sak: Awaited<ReturnType<typeof backendApi.hentKontrollsak>>;
    try {
      sak = await backendApi.hentKontrollsak(token, sakReferanse);
    } catch (feil) {
      return tekniskFeilSvar(feil, { kontekst: "laste opp fil", sakId: sakReferanse, request });
    }
    if (!hentStegbaserteSaksregler(sak.steg).kanLasteOppFiler) {
      throw data("Ingen tilgang til å laste opp filer", { status: 403 });
    }
    let sisteFil: Awaited<ReturnType<typeof backendApi.lastOppFil>> | undefined;
    for (const [indeks, fil] of filer.entries()) {
      try {
        sisteFil = lastetOppFraDokument
          ? await backendApi.lastOppFil(token, sakReferanse, fil, true)
          : await backendApi.lastOppFil(token, sakReferanse, fil);
      } catch (feil) {
        if (feil instanceof BackendFeilException && feil.status < 500) {
          return { message: delvisFeilmelding(filer, indeks, feil.message) };
        }
        const svar = tekniskFeilSvar(feil, {
          kontekst: "laste opp fil",
          sakId: sakReferanse,
          request,
        });
        // Filene før feilen er lagret. Si det, så brukeren ikke laster dem opp to ganger.
        if (indeks > 0) {
          svar.data = {
            ...svar.data,
            delvis: `${indeks} av ${filer.length} filer ble lastet opp før feilen. Sjekk listen før du prøver igjen.`,
          };
        }
        return svar;
      }
    }
    return sisteFil;
  }

  const tilgang = await hentSakstilgangFraMock(request, sakReferanse);
  if (!tilgang) {
    throw data("Sak ikke funnet", { status: 404 });
  }
  if (!tilgang.kanLasteOppFiler) {
    throw data("Ingen tilgang til å laste opp filer", { status: 403 });
  }

  const innlogget = await hentInnloggetBruker({ request });
  const nyeFiler = filer.map((fil) => {
    const nyFil = leggTilFil(request, String(tilgang.sak.id), fil, innlogget.name);
    if (lastetOppFraDokument) {
      nyFil.lastetOppFraDokument = true;
    }
    leggTilHendelse(request, tilgang.sak, "FIL_LASTET_OPP", undefined, {
      beskrivelse: nyFil.filnavn,
      opprettetAvNavn: innlogget.name,
    });
    return nyFil;
  });
  return nyeFiler[nyeFiler.length - 1];
}

/** Ved flere filer: si hvilken fil som feilet, og hvor mange som allerede ble lastet opp. */
function delvisFeilmelding(filer: File[], indeks: number, melding: string) {
  if (filer.length === 1) return melding;
  const lastetOpp =
    indeks === 0
      ? "Ingen filer ble lastet opp."
      : `${indeks} av ${filer.length} filer ble lastet opp.`;
  return `${filer[indeks].name}: ${melding} ${lastetOpp}`;
}
