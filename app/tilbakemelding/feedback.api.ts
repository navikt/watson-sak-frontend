import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";
import { hentOboTokenForApi } from "~/auth/access-token";
import { env, skalBrukeMockdata } from "~/config/env.server";
import type { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { hentAlleFeatureFlagg } from "~/feature-toggling/utils.server";
import { logger } from "~/logging/logging";
import { finnRegistrertUndersokelse } from "./undersokelser";

const MAKS_PAYLOAD_BYTES = 32 * 1024;
const LUMI_TIMEOUT_MS = 8_000;
const GYLDIG_CALL_ID = /^[A-Za-z0-9-]{1,64}$/;
/** Statuskoder fra Lumi som gir mening for widgeten. Alt annet blir 502. */
const VIDERESENDTE_FEILSTATUSER = new Set([400, 413, 429]);

const LumiPayloadKontrakt = z.object({
  surveyId: z.string().min(1),
});

class PayloadForStorFeil extends Error {
  constructor() {
    super("Payload overstiger maks tillatt størrelse");
    this.name = "PayloadForStorFeil";
  }
}

function tillatteOrigins(request: Request): Set<string> {
  if (env.APP_ORIGINS) {
    return new Set(
      env.APP_ORIGINS.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    );
  }
  // Lokalt (uten APP_ORIGINS) treffer nettleseren appen direkte, så request-URL-en er riktig origin.
  return new Set([new URL(request.url).origin]);
}

/**
 * CSRF-vern: krever `Origin` fra en kjent ingress, og avviser alt annet enn
 * `Sec-Fetch-Site: same-origin` når nettleseren sender headeren.
 */
function erSameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite && secFetchSite !== "same-origin") {
    return false;
  }
  const origin = request.headers.get("origin");
  return origin !== null && tillatteOrigins(request).has(origin);
}

async function lesBodyMedGrense(request: Request, maksBytes: number): Promise<string> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const oppgittLengde = Number(contentLengthHeader);
    if (Number.isFinite(oppgittLengde) && oppgittLengde > maksBytes) {
      throw new PayloadForStorFeil();
    }
  }

  if (!request.body) {
    const buffer = await request.arrayBuffer();
    if (buffer.byteLength > maksBytes) {
      throw new PayloadForStorFeil();
    }
    return new TextDecoder().decode(buffer);
  }

  const reader = request.body.getReader();
  const deler: Uint8Array[] = [];
  let totaltBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (value) {
        totaltBytes += value.byteLength;
        if (totaltBytes > maksBytes) {
          await reader.cancel();
          throw new PayloadForStorFeil();
        }
        deler.push(value);
      }
    }
  } finally {
    reader.releaseLock();
  }

  const samlet = new Uint8Array(totaltBytes);
  let posisjon = 0;
  for (const del of deler) {
    samlet.set(del, posisjon);
    posisjon += del.byteLength;
  }
  return new TextDecoder().decode(samlet);
}

function feilnavn(feil: unknown): string {
  if (
    typeof feil === "object" &&
    feil !== null &&
    "name" in feil &&
    typeof feil.name === "string"
  ) {
    return feil.name;
  }
  return typeof feil;
}

function hentCallId(request: Request): string {
  const callId = request.headers.get("nav-call-id");
  return callId && GYLDIG_CALL_ID.test(callId) ? callId : crypto.randomUUID();
}

async function erFlaggPaa(
  navIdent: string | null,
  flagg: FeatureFlagg,
  request: Request,
): Promise<boolean> {
  try {
    const alle = await hentAlleFeatureFlagg(navIdent ?? "");
    return alle[flagg] === true;
  } catch {
    logger.warn("Kunne ikke hente feature-flagg for Lumi-innsending", {
      hendelse: "lumi_flagg_feil",
      sti: new URL(request.url).pathname,
    });
    return false;
  }
}

/**
 * 🔴 Rød sone: BFF-endepunkt for innsending av Lumi-tilbakemeldinger.
 * Validerer CSRF, størrelse, surveyId, feature-flagg og Entra ID-token, veksler til OBO-token
 * mot Lumi og sender bare statuskode og Retry-After tilbake, uten å logge svarinnhold eller PII.
 */
export async function action({ request }: ActionFunctionArgs): Promise<Response> {
  if (request.method !== "POST") {
    return new Response(null, { status: 405 });
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.startsWith("application/json")) {
    return new Response(null, { status: 415 });
  }

  if (!erSameOrigin(request)) {
    logger.warn("Avviste Lumi-innsending fra ukjent opprinnelse", {
      hendelse: "lumi_csrf_avvist",
    });
    return new Response(null, { status: 403 });
  }

  let bodyText: string;
  try {
    bodyText = await lesBodyMedGrense(request, MAKS_PAYLOAD_BYTES);
  } catch (feil) {
    return new Response(null, { status: feil instanceof PayloadForStorFeil ? 413 : 400 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(bodyText);
  } catch {
    return new Response(null, { status: 400 });
  }

  const kontrakt = LumiPayloadKontrakt.safeParse(parsedJson);
  const undersokelse = kontrakt.success
    ? finnRegistrertUndersokelse(kontrakt.data.surveyId)
    : undefined;
  if (!undersokelse) {
    return new Response(null, { status: 400 });
  }

  const erLokaltUtenLumi =
    (skalBrukeMockdata || env.ENVIRONMENT.startsWith("local")) && !env.LUMI_API_HOST;
  if (erLokaltUtenLumi) {
    return new Response(null, { status: 201 });
  }

  const { LUMI_API_HOST, LUMI_AUDIENCE, LUMI_FEEDBACK_PATH } = env;
  if (!LUMI_API_HOST || !LUMI_AUDIENCE || !LUMI_FEEDBACK_PATH) {
    logger.error("Lumi-konfigurasjon mangler i miljøet", { hendelse: "lumi_konfig_mangler" });
    return new Response(null, { status: 500 });
  }

  const obo = await hentOboTokenForApi(request, LUMI_AUDIENCE);
  if (!obo.ok) {
    return new Response(null, { status: obo.grunn === "uautentisert" ? 401 : 500 });
  }

  if (!(await erFlaggPaa(obo.navIdent, undersokelse.featureFlagg, request))) {
    return new Response(null, { status: 403 });
  }

  const callId = hentCallId(request);
  let response: Response;
  try {
    response = await fetch(`${LUMI_API_HOST}${LUMI_FEEDBACK_PATH}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${obo.token}`,
        "Content-Type": "application/json",
        "Nav-Call-Id": callId,
      },
      body: bodyText,
      redirect: "error",
      signal: AbortSignal.timeout(LUMI_TIMEOUT_MS),
    });
  } catch (feil) {
    const navn = feilnavn(feil);
    const erTimeout = navn === "TimeoutError";
    logger.warn(
      erTimeout ? "Lumi API svarte ikke innen tidsfristen" : "Nettverksfeil mot Lumi API",
      { hendelse: erTimeout ? "lumi_timeout" : "lumi_nettverksfeil", feiltype: navn, callId },
    );
    return new Response(null, { status: erTimeout ? 504 : 502 });
  }

  if (!response.ok) {
    logger.warn("Lumi API svarte med feilstatus", {
      hendelse: "lumi_feilrespons",
      status: response.status,
      callId,
    });
  }

  const responsHeadere = new Headers();
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    responsHeadere.set("Retry-After", retryAfter);
  }

  const klientStatus =
    response.ok || VIDERESENDTE_FEILSTATUSER.has(response.status) ? response.status : 502;
  return new Response(null, { status: klientStatus, headers: responsHeadere });
}
