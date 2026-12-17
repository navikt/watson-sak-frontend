import { parseSakId, parseUuid } from "~/saker/sti-param.server";
import { data, isRouteErrorResponse } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { env, skalBrukeMockdata } from "~/config/env.server";
import * as backendApi from "~/saker/api.server";
import type { DokumentInnhold } from "~/saker/filer/typer";
import { kanEndreSak, kanLasteOppFiler, kanLeseSaksinnhold } from "~/saker/sakstilgang";
import { hentSakstilgangFraMock } from "~/saker/tilgang.server";
import {
  hentDokument,
  hentDokumentHistorikk,
  hentDokumenttreForSak,
  lagreDokument,
  opprettEllerOppdaterDokumentHistorikk,
} from "../mock-data.server";
import { hentStegbaserteSaksregler } from "../../stegregler";
import { hentMapperstier, hentMapperstierFraMock } from "../mapper/mapper.server";
import { getSaksenhet } from "~/saker/selectors";
import { tilAvdelingsvariabel } from "~/kodeverk/enheter";
import { mockKodeverk } from "~/testing/mock-store/kodeverk.server";
import { tekniskFeilSvar } from "~/feilhåndtering/teknisk-feil.server";
import { hentKommentarliste as hentKommentarlisteFraBackend } from "./kommentarer/kommentarer.api.server";
import { hentKommentarliste as hentKommentarlisteFraMock } from "./kommentarer/mock-data.server";
import { logger } from "~/logging/logging";
import type { Kommentarliste } from "./kommentarer/typer";
import type { Route } from "./+types/DokumentSide.route";
import type { KontrollsakResponse } from "~/saker/types.backend";
import type { VariabelVerdier } from "./variabler/variabel-typer";

function byggVariabelVerdier(
  sak: KontrollsakResponse,
  innlogget: Awaited<ReturnType<typeof hentInnloggetBruker>>,
  avdeling: string | undefined,
): VariabelVerdier {
  return {
    navn: sak.personNavn,
    fødselsnummer: sak.personIdent,
    saksnummer: `Sak ${sak.id}`,
    saksbehandler: innlogget.name,
    // Sakens hovedavdeling med små bokstaver («vest»). Mot backend løses den av
    // watson-admin-api, samme sted som PDF-en, så redigerer og PDF alltid er like.
    avdeling,
  };
}

function erUtloggetFeil(feil: unknown): boolean {
  return harStatus(feil, 401);
}

function harStatus(feil: unknown, status: number): boolean {
  if (isRouteErrorResponse(feil)) return feil.status === status;
  if (feil instanceof Response) return feil.status === status;
  if (!feil || typeof feil !== "object" || !("init" in feil)) return false;
  const init = feil.init;
  return !!init && typeof init === "object" && "status" in init && init.status === status;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const innlogget = await hentInnloggetBruker({ request });
  if (innlogget.erLesebruker) {
    throw data({ avvisningsgrunn: "HOLMES_LESEBRUKER" }, { status: 403 });
  }

  if (!skalBrukeMockdata) {
    const sakReferanse = parseSakId(params.sakId);
    const docId = parseUuid(params.docId, "docId");
    if (!sakReferanse || !docId) {
      throw data("Mangler sak eller dokument", { status: 400 });
    }

    const token = await getBackendOboToken(request);
    // Kommentarene hentes parallelt med dokument og historikk, slik at panelet er
    // fylt allerede ved første render. Feiler kommentarkallet, vil vi fortsatt vise
    // dokumentet – kommentarer skal ikke kunne blokkere saksbehandlingen.
    const [sak, dokument, dokumentHistorikk, kommentarresultat, mapper, avdeling] =
      await Promise.all([
        backendApi.hentKontrollsak(token, sakReferanse),
        backendApi.hentDokument(token, sakReferanse, docId),
        // Backend skjuler dokumenthistorikk (404) på avsluttede saker. Det skal ikke
        // hindre visning av det arkiverte dokumentet.
        backendApi
          .hentDokumentHistorikk(token, sakReferanse, docId)
          .catch((feil: unknown) => (harStatus(feil, 404) ? null : Promise.reject(feil))),
        hentKommentarlisteFraBackend(token, sakReferanse, docId)
          .then((liste) => ({ liste, feilet: false }))
          .catch((feil: unknown): { liste: Kommentarliste | null; feilet: true } => {
            if (erUtloggetFeil(feil)) throw feil;
            logger.warn("Kunne ikke hente kommentarer for dokument", {
              docId,
              feiltype: feil instanceof Error ? feil.name : typeof feil,
            });
            return { liste: null, feilet: true };
          }),
        hentMapperstier(token, sakReferanse),
        // Mangler avdelingen, vises variabelen tom. Det skal ikke blokkere dokumentet.
        backendApi
          .hentDokumentvariabler(token, sakReferanse)
          .then((variabler) => variabler.avdeling)
          .catch((feil: unknown) => {
            if (erUtloggetFeil(feil)) throw feil;
            logger.warn("Kunne ikke hente dokumentvariabler", {
              feiltype: feil instanceof Error ? feil.name : typeof feil,
            });
            return undefined;
          }),
      ]);

    const kanSe = kanLeseSaksinnhold(sak, innlogget);

    if (!kanSe) {
      throw data("Ingen tilgang til denne saken", { status: 403 });
    }
    if (!dokumentHistorikk && sak.steg !== "AVSLUTTET") {
      throw data("Dokument ikke funnet", { status: 404 });
    }

    return {
      dokument,
      dokumenter: sak.dokumenter ?? [],
      mapper,
      dokumentHistorikk: dokumentHistorikk?.items ?? [],
      // Holmes-lesere skal ikke arve backendens kommentartilgang.
      kommentarliste:
        (kommentarresultat.liste
          ? {
              ...kommentarresultat.liste,
              kanKommentere: kommentarresultat.liste.kanKommentere && !innlogget.erLesebruker,
            }
          : null) ??
        ({
          dokumentId: docId,
          arkivert: dokument.arkivert ?? null,
          kanKommentere: false,
          traader: [],
        } satisfies Kommentarliste),
      kommentarinnlastingFeilet: kommentarresultat.feilet,
      sakReferanse,
      kanRedigere:
        kanSe &&
        !innlogget.erLesebruker &&
        hentStegbaserteSaksregler(sak.steg).kanRedigereDokumenter &&
        !dokument.arkivert,
      // Styrer bare visningen. `mapper.api.ts` sjekker samme regel på serveren.
      kanEndreMapper:
        !innlogget.erLesebruker &&
        kanLasteOppFiler(sak, innlogget) &&
        hentStegbaserteSaksregler(sak.steg).kanLasteOppFiler,
      kanFlytteDokumenter:
        !innlogget.erLesebruker &&
        kanEndreSak(sak, innlogget) &&
        hentStegbaserteSaksregler(sak.steg).kanLasteOppFiler,
      variabelVerdier: byggVariabelVerdier(sak, innlogget, avdeling),
      miljø: env.ENVIRONMENT,
    };
  }

  const tilgang = await hentSakstilgangFraMock(request, parseSakId(params.sakId));
  if (!tilgang) {
    throw data("Sak ikke funnet", { status: 404 });
  }
  if (!tilgang.kanSe) {
    throw data("Ingen tilgang til denne saken", { status: 403 });
  }

  const dokument = await hentDokument(
    request,
    String(tilgang.sak.id),
    parseUuid(params.docId, "docId"),
  );
  if (!dokument) {
    throw data("Dokument ikke funnet", { status: 404 });
  }
  const kommentarliste = hentKommentarlisteFraMock(
    request,
    String(tilgang.sak.id),
    parseUuid(params.docId, "docId"),
    {
      innloggetIdent: innlogget.navIdent,
      arkivert: dokument.arkivert ?? null,
      sakAvsluttet: tilgang.sak.steg === "AVSLUTTET",
    },
  );

  return {
    dokument,
    dokumenter: hentDokumenttreForSak(request, String(tilgang.sak.id)),
    mapper: hentMapperstierFraMock(request, String(tilgang.sak.id)),
    dokumentHistorikk: hentDokumentHistorikk(
      request,
      String(tilgang.sak.id),
      parseUuid(params.docId, "docId"),
    ),
    kommentarliste: innlogget.erLesebruker
      ? { ...kommentarliste, kanKommentere: false }
      : kommentarliste,
    kommentarinnlastingFeilet: false,
    sakReferanse: parseSakId(params.sakId),
    kanRedigere: tilgang.kanRedigereDokumenter && !dokument.arkivert,
    kanEndreMapper: tilgang.kanLasteOppFiler,
    kanFlytteDokumenter: tilgang.kanEndreFiler,
    variabelVerdier: byggVariabelVerdier(
      tilgang.sak,
      innlogget,
      tilAvdelingsvariabel(mockKodeverk.enheter, getSaksenhet(tilgang.sak)),
    ),
    miljø: env.ENVIRONMENT,
  };
}

function normaliserTittel(verdi: unknown): string {
  if (typeof verdi !== "string") {
    return "Uten tittel";
  }
  const trimmet = verdi.trim();
  return trimmet.length > 0 ? trimmet : "Uten tittel";
}

function erGyldigInnhold(verdi: unknown): verdi is DokumentInnhold {
  return (
    Array.isArray(verdi) &&
    verdi.length > 0 &&
    verdi.every((node) => node !== null && typeof node === "object" && !Array.isArray(node))
  );
}

export async function action({ request, params }: Route.ActionArgs) {
  const sakReferanse = parseSakId(params.sakId);
  const docId = parseUuid(params.docId, "docId");
  if (!sakReferanse || !docId) {
    throw data("Mangler sak eller dokument", { status: 400 });
  }

  if (!skalBrukeMockdata) {
    if (request.method !== "PUT") {
      throw data("Metoden støttes ikke", { status: 405 });
    }
    const innlogget = await hentInnloggetBruker({ request });
    if (innlogget.erLesebruker) {
      throw data("Lesebrukere kan ikke redigere dokumenter", { status: 403 });
    }

    let token: string;
    let sak: KontrollsakResponse;
    try {
      token = await getBackendOboToken(request);
      sak = await backendApi.hentKontrollsak(token, sakReferanse);
    } catch (feil) {
      return tekniskFeilSvar(feil, { kontekst: "lagre dokument", sakId: sakReferanse, request });
    }
    if (!hentStegbaserteSaksregler(sak.steg).kanRedigereDokumenter) {
      throw data("Dokumenter kan ikke redigeres før saken er satt til Utredning", { status: 403 });
    }
    let kropp: { tittel?: unknown; innhold?: unknown; opprettHistorikk?: unknown };
    try {
      kropp = (await request.json()) as { tittel?: unknown; innhold?: unknown };
    } catch {
      throw data("Ugyldig JSON i forespørselen", { status: 400 });
    }
    if (!erGyldigInnhold(kropp.innhold)) {
      throw data("Ugyldig dokumentinnhold", { status: 400 });
    }

    let oppdatert: Awaited<ReturnType<typeof backendApi.lagreDokument>>;
    try {
      oppdatert = await backendApi.lagreDokument(token, sakReferanse, docId, {
        tittel: normaliserTittel(kropp.tittel),
        innhold: kropp.innhold,
        opprettHistorikk: kropp.opprettHistorikk === true,
      });
    } catch (feil) {
      return tekniskFeilSvar(feil, { kontekst: "lagre dokument", sakId: sakReferanse, request });
    }

    return { ok: true as const, tittel: oppdatert.tittel, endretDato: oppdatert.endretDato };
  }
  if (request.method !== "PUT") {
    throw data("Metoden støttes ikke", { status: 405 });
  }

  let tilgang: Awaited<ReturnType<typeof hentSakstilgangFraMock>>;
  try {
    tilgang = await hentSakstilgangFraMock(request, sakReferanse);
  } catch (feil) {
    return tekniskFeilSvar(feil, { kontekst: "lagre dokument", sakId: sakReferanse, request });
  }
  if (!tilgang) {
    throw data("Sak ikke funnet", { status: 404 });
  }
  if (!tilgang.kanRedigereDokumenter) {
    throw data("Ingen tilgang til å redigere dokumentet", { status: 403 });
  }

  let kropp: { tittel?: unknown; innhold?: unknown; opprettHistorikk?: unknown };
  try {
    kropp = (await request.json()) as { tittel?: unknown; innhold?: unknown };
  } catch {
    throw data("Ugyldig JSON i forespørselen", { status: 400 });
  }
  if (!erGyldigInnhold(kropp.innhold)) {
    throw data("Ugyldig dokumentinnhold", { status: 400 });
  }

  let oppdatert: ReturnType<typeof lagreDokument>;
  try {
    const innlogget = await hentInnloggetBruker({ request });
    oppdatert = lagreDokument(request, String(tilgang.sak.id), docId, {
      tittel: normaliserTittel(kropp.tittel),
      innhold: kropp.innhold,
      endretAv: innlogget.name,
    });

    if (!oppdatert) {
      throw data("Dokument ikke funnet", { status: 404 });
    }
    if (kropp.opprettHistorikk === true) {
      opprettEllerOppdaterDokumentHistorikk(request, String(tilgang.sak.id), docId, innlogget.name);
    }
  } catch (feil) {
    return tekniskFeilSvar(feil, { kontekst: "lagre dokument", sakId: sakReferanse, request });
  }

  return { ok: true as const, tittel: oppdatert.tittel, endretDato: oppdatert.endretDato };
}
