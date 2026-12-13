import { kastHvisUtlogget } from "~/auth/session-utløpt.server";
import { BACKEND_API_URL } from "~/config/env.server";
import { logger } from "~/logging/logging";
import { BackendFeilException } from "~/saker/api-core.server";
import {
  korrigeringSchema,
  korrigeringsgrunnlagSchema,
  type Korrigering,
  type Korrigeringsgrunnlag,
  type Korrigeringsskjema,
} from "./types";

/** En kjent tilstand fra backend som brukeren skal se, for eksempel at saken er endret. */
export type Korrigeringsavvisning = { avvist: true; melding: string };

const MELDINGER: Record<number, string> = {
  400: "Skjemaet ble avvist. Sjekk feltene og prøv igjen.",
  403: "Du har ikke tilgang til å korrigere saker.",
  404: "Fant ingen sak med denne saks-ID-en.",
};

function sti(sakId: number, suffiks = "") {
  return `${BACKEND_API_URL}/api/v1/admin/kontrollsaker/${sakId}/korrigering${suffiks}`;
}

/** 409 har en forklaring fra backend (sperre, ugyldig målsteg eller utdatert versjon) som vises som den er. */
async function avvisning(response: Response): Promise<Korrigeringsavvisning> {
  if (response.status === 409) {
    const problem = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const detalj = typeof problem?.detail === "string" ? problem.detail : null;
    return { avvist: true, melding: detalj ?? "Saken kan ikke korrigeres akkurat nå." };
  }
  return { avvist: true, melding: MELDINGER[response.status] };
}

async function kall<T>(
  url: string,
  token: string,
  schema: { safeParse: (data: unknown) => { success: true; data: T } | { success: false } },
  init: RequestInit = {},
): Promise<T | Korrigeringsavvisning> {
  if (!BACKEND_API_URL) throw new Error("Mangler backend-url for korrigering.");
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!response.ok) {
    kastHvisUtlogget(response);
    if (response.status in MELDINGER || response.status === 409) {
      logger.warn("Korrigering avvist av Watson Admin API", { status: response.status });
      return avvisning(response);
    }
    logger.error("Feil fra Watson Admin API ved korrigering", { status: response.status });
    // Statusen avgjør om tekniskFeilSvar vet at endringen ble rullet tilbake (5xx) eller ikke (502/504).
    throw new BackendFeilException(response.status, "Kunne ikke korrigere saken.");
  }
  const resultat = schema.safeParse(await response.json());
  if (!resultat.success) {
    logger.error("Ugyldig svar fra Watson Admin API ved korrigering");
    throw new Error("Ugyldig svar fra watson-admin-api (korrigering)");
  }
  return resultat.data;
}

export function erAvvisning(svar: unknown): svar is Korrigeringsavvisning {
  return typeof svar === "object" && svar !== null && "avvist" in svar;
}

export function hentKorrigeringsgrunnlag(token: string, sakId: number) {
  return kall<Korrigeringsgrunnlag>(sti(sakId), token, korrigeringsgrunnlagSchema);
}

export function forhandsvisKorrigering(token: string, skjema: Korrigeringsskjema) {
  return kall<Korrigering>(sti(skjema.sakId, "/forhandsvisning"), token, korrigeringSchema, {
    method: "POST",
    body: JSON.stringify({ tilSteg: skjema.tilSteg, versjon: skjema.versjon }),
  });
}

export function korriger(token: string, skjema: Korrigeringsskjema) {
  return kall<Korrigering>(sti(skjema.sakId), token, korrigeringSchema, {
    method: "POST",
    body: JSON.stringify({
      tilSteg: skjema.tilSteg,
      versjon: skjema.versjon,
      begrunnelse: skjema.begrunnelse,
      referanse: skjema.referanse,
      meldtAvNavIdent: skjema.meldtAvNavIdent,
    }),
  });
}
