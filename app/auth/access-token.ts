import { getToken, requestOboToken, validateToken } from "@navikt/oasis";
import { redirect } from "react-router";
import { env, isDev } from "~/config/env.server";
import { logger } from "~/logging/logging";

/**
 * Returnerer et OBO-token for å kalle backend-APIene
 */
export async function getBackendOboToken(request: Request): Promise<string> {
  return getOboToken({
    request,
    audience: `api://${env.CLUSTER}.holmes.watson-admin-api/.default`,
  });
}

type GetOboTokenArgs = {
  request: Request;
  audience: string;
};
async function getOboToken({ request, audience }: GetOboTokenArgs): Promise<string> {
  if (isDev) {
    if (!env.DEVELOPMENT_OAUTH_TOKEN) {
      throw new Error("Du må sette DEVELOPMENT_OAUTH_TOKEN i .env");
    }
    return Promise.resolve(env.DEVELOPMENT_OAUTH_TOKEN);
  }
  const token = await getValidToken(request);

  const obo = await requestOboToken(token, audience);
  if (!obo.ok) {
    logger.warn("Tokenveksling mot backend feilet", { hendelse: "obo_feil" });
    throw redirect(`/oauth2/login`);
  }

  return obo.token;
}

export async function getValidToken(request: Request): Promise<string> {
  if (isDev) {
    if (!env.DEVELOPMENT_OAUTH_TOKEN) {
      throw new Error("Du må sette DEVELOPMENT_OAUTH_TOKEN i .env");
    }
    return Promise.resolve(env.DEVELOPMENT_OAUTH_TOKEN);
  }
  const authHeader = request.headers.get("Authorization");
  if (authHeader == null) {
    throw redirect(`/oauth2/login`);
  }

  const token: string | null | undefined = getToken(authHeader);
  if (!token) {
    throw redirect(`/oauth2/login`);
  }

  const validationResult = await validateToken(token);
  if (!validationResult.ok) {
    throw redirect(`/oauth2/login`);
  }

  return token;
}

export type ApiOboResultat =
  | { ok: true; token: string; navIdent: string | null }
  | { ok: false; grunn: "uautentisert" | "obo_feil" };

/**
 * Validerer innkommende token og veksler til OBO-token for [audience], for API-ruter som skal
 * svare med statuskode i stedet for å sende brukeren til innlogging.
 * Lokalt (`isDev`) brukes `DEVELOPMENT_OAUTH_TOKEN`, som i [getBackendOboToken].
 */
export async function hentOboTokenForApi(
  request: Request,
  audience: string,
): Promise<ApiOboResultat> {
  if (isDev) {
    return env.DEVELOPMENT_OAUTH_TOKEN
      ? { ok: true, token: env.DEVELOPMENT_OAUTH_TOKEN, navIdent: null }
      : { ok: false, grunn: "uautentisert" };
  }

  const token = getToken(request.headers.get("Authorization") ?? "");
  if (!token) {
    return { ok: false, grunn: "uautentisert" };
  }

  const validering = await validateToken(token);
  if (!validering.ok) {
    return { ok: false, grunn: "uautentisert" };
  }

  const obo = await requestOboToken(token, audience);
  if (!obo.ok) {
    logger.warn("Tokenveksling feilet", { hendelse: "obo_feil", feiltype: obo.error.name });
    return { ok: false, grunn: "obo_feil" };
  }

  const navIdent = validering.payload.NAVident;
  return { ok: true, token: obo.token, navIdent: typeof navIdent === "string" ? navIdent : null };
}
