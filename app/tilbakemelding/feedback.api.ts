import { getToken, requestAzureOboToken, validateAzureToken } from "@navikt/oasis";
import type { ActionFunctionArgs } from "react-router";
import { z } from "zod";
import { env, skalBrukeMockdata } from "~/config/env.server";
import { logger } from "~/logging/logging";
import { REGISTRERTE_SURVEY_IDER } from "./survey-ider";

const MAKS_PAYLOAD_BYTES = 32 * 1024;
const LUMI_TIMEOUT_MS = 8_000;

const LumiPayloadKontrakt = z.object({
  surveyId: z.string().min(1),
});

class PayloadForStorFeil extends Error {
  constructor() {
    super("Payload overstiger maks tillatt størrelse");
    this.name = "PayloadForStorFeil";
  }
}

function erLokalHost(host: string): boolean {
  return host.startsWith("localhost") || host.startsWith("127.0.0.1");
}

function erSameOrigin(request: Request): boolean {
  const secFetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");

  if (!secFetchSite && !origin) {
    return false;
  }

  if (secFetchSite && secFetchSite !== "same-origin") {
    return false;
  }

  if (origin) {
    let originUrl: URL;
    let requestUrl: URL;
    try {
      originUrl = new URL(origin);
      requestUrl = new URL(request.url);
    } catch {
      return false;
    }

    const forventetHost =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host") ||
      requestUrl.host;

    if (originUrl.host !== forventetHost) {
      return false;
    }

    if (originUrl.protocol !== "https:" && !erLokalHost(forventetHost)) {
      return false;
    }
  }

  return true;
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

/**
 * 🔴 Rød sone: BFF-endepunkt for innsending av Lumi-tilbakemeldinger.
 * Validerer CSRF, størrelse, surveyId og Entra ID-token, veksler til OBO-token mot Lumi
 * og videresender kun HTTP-statuskode og Retry-After uten å logge svarinnhold eller PII.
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
    return new Response(null, { status: 403 });
  }

  let bodyText: string;
  try {
    bodyText = await lesBodyMedGrense(request, MAKS_PAYLOAD_BYTES);
  } catch (feil) {
    if (feil instanceof PayloadForStorFeil) {
      return new Response(null, { status: 413 });
    }
    return new Response(null, { status: 400 });
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(bodyText);
  } catch {
    return new Response(null, { status: 400 });
  }

  const kontrakt = LumiPayloadKontrakt.safeParse(parsedJson);
  if (!kontrakt.success || !REGISTRERTE_SURVEY_IDER.has(kontrakt.data.surveyId)) {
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

  const token = getToken(request);
  if (!token) {
    return new Response(null, { status: 401 });
  }

  const validering = await validateAzureToken(token);
  if (!validering.ok) {
    return new Response(null, { status: 401 });
  }

  const obo = await requestAzureOboToken(token, LUMI_AUDIENCE);
  if (!obo.ok) {
    logger.error("Tokenveksling mot Lumi feilet", {
      hendelse: "lumi_obo_feil",
      feiltype: obo.error.name,
    });
    return new Response(null, { status: 500 });
  }

  const callId = request.headers.get("nav-call-id") ?? crypto.randomUUID();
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
    const feilNavn =
      feil instanceof Error
        ? feil.name
        : typeof feil === "object" &&
            feil !== null &&
            "name" in feil &&
            typeof feil.name === "string"
          ? feil.name
          : typeof feil;
    const erTimeout = feilNavn === "TimeoutError";
    logger.warn(
      erTimeout ? "Lumi API svarte ikke innen tidsfristen" : "Nettverksfeil mot Lumi API",
      {
        hendelse: erTimeout ? "lumi_timeout" : "lumi_nettverksfeil",
        feiltype: feilNavn,
        callId,
      },
    );
    return new Response(null, { status: erTimeout ? 504 : 502 });
  }

  const responsHeadere = new Headers();
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    responsHeadere.set("Retry-After", retryAfter);
  }

  if (!response.ok) {
    logger.warn("Lumi API svarte med feilstatus", {
      hendelse: "lumi_feilrespons",
      status: response.status,
      callId,
    });
  }

  const klientStatus = response.status >= 500 ? 502 : response.status;
  return new Response(null, { status: klientStatus, headers: responsHeadere });
}
