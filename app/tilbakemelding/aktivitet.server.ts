import { z } from "zod";
import { BACKEND_API_URL } from "~/config/env.server";
import { logger } from "~/logging/logging";

export const BrukerAktivitetSchema = z.object({
  harEgneSaker: z.boolean(),
  harOpprettetSak: z.boolean(),
  harFlyttetSak: z.boolean(),
});

export type BrukerAktivitet = z.infer<typeof BrukerAktivitetSchema>;

export const INGEN_BRUKERAKTIVITET: BrukerAktivitet = {
  harEgneSaker: false,
  harOpprettetSak: false,
  harFlyttetSak: false,
};

export const MOCK_BRUKERAKTIVITET: BrukerAktivitet = {
  harEgneSaker: true,
  harOpprettetSak: true,
  harFlyttetSak: true,
};

const AKTIVITET_TIMEOUT_MS = 3_000;

/**
 * Henter aktivitetssammendrag for innlogget saksbehandler fra watson-admin-api.
 * Feiler stille til [INGEN_BRUKERAKTIVITET] slik at manglende svar aldri påvirker sidelasting.
 */
export async function hentBrukerAktivitet(token: string): Promise<BrukerAktivitet> {
  let response: Response;
  try {
    response = await fetch(`${BACKEND_API_URL}/api/innlogget-bruker/aktivitet`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(AKTIVITET_TIMEOUT_MS),
    });
  } catch (feil) {
    logger.warn("Klarte ikke hente brukeraktivitet — faller tilbake til ingen aktivitet", {
      feiltype: feil instanceof Error ? feil.name : typeof feil,
    });
    return INGEN_BRUKERAKTIVITET;
  }

  if (!response.ok) {
    logger.warn("Brukeraktivitet-API svarte med feil — faller tilbake til ingen aktivitet", {
      status: response.status,
    });
    return INGEN_BRUKERAKTIVITET;
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    logger.warn("Respons fra brukeraktivitet-API var ikke gyldig JSON");
    return INGEN_BRUKERAKTIVITET;
  }

  const parsed = BrukerAktivitetSchema.safeParse(json);
  if (!parsed.success) {
    logger.warn("Respons fra brukeraktivitet-API hadde ugyldig format");
    return INGEN_BRUKERAKTIVITET;
  }

  return parsed.data;
}
