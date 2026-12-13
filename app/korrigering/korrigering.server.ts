import { data } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { skalBrukeMockdata } from "~/config/env.server";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { hentAlleFeatureFlagg } from "~/feature-toggling/utils.server";
import { tekniskFeilSvar } from "~/feilhåndtering/teknisk-feil.server";
import type { Route } from "./+types/KorrigeringSide.route";
import {
  erAvvisning,
  forhandsvisKorrigering,
  hentKorrigeringsgrunnlag,
  korriger,
} from "./api.server";
import {
  forhandsvisMockKorrigering,
  hentMockKorrigeringsgrunnlag,
  mockKorriger,
} from "./mock.server";
import {
  korrigeringsskjemaSchema,
  type KorrigeringActionData,
  type Korrigeringsgrunnlag,
  type Korrigeringsskjema,
} from "./types";

const SAK_ID = /^\d{1,18}$/;

/** Siden finnes bare for Team Holmes og når flagget er på. Backend sjekker begge deler uansett. */
async function krevKorrigeringstilgang(request: Request) {
  const bruker = await hentInnloggetBruker({ request });
  const featureFlagg = await hentAlleFeatureFlagg(bruker.navIdent);
  if (!featureFlagg[FeatureFlagg.KORRIGERING]) {
    throw data("Siden finnes ikke.", { status: 404 });
  }
  if (!bruker.kanKorrigere) {
    throw data("Du har ikke tilgang til å korrigere saker.", { status: 403 });
  }
}

export async function loader({ request }: Route.LoaderArgs): Promise<{
  sakId: string | null;
  grunnlag: Korrigeringsgrunnlag | null;
  feil: string | null;
}> {
  await krevKorrigeringstilgang(request);
  const sakId = new URL(request.url).searchParams.get("sakId")?.trim() || null;
  if (!sakId) return { sakId: null, grunnlag: null, feil: null };
  if (!SAK_ID.test(sakId)) {
    return { sakId, grunnlag: null, feil: "Saks-ID-en kan bare inneholde siffer." };
  }

  const svar = skalBrukeMockdata
    ? hentMockKorrigeringsgrunnlag(request, Number(sakId))
    : await hentKorrigeringsgrunnlag(await getBackendOboToken(request), Number(sakId));
  return erAvvisning(svar)
    ? { sakId, grunnlag: null, feil: svar.melding }
    : { sakId, grunnlag: svar, feil: null };
}

export async function action({ request }: Route.ActionArgs) {
  await krevKorrigeringstilgang(request);
  const formData = await request.formData();
  const handling = formData.get("handling");
  if (handling !== "forhandsvis" && handling !== "korriger") {
    throw data("Ukjent handling", { status: 400 });
  }

  const skjema = korrigeringsskjemaSchema.safeParse(Object.fromEntries(formData));
  if (!skjema.success) {
    const feil: Partial<Record<keyof Korrigeringsskjema, string>> = {};
    for (const issue of skjema.error.issues) {
      const felt = issue.path[0] as keyof Korrigeringsskjema;
      feil[felt] ??= issue.message;
    }
    return { type: "valideringsfeil", feil } satisfies KorrigeringActionData;
  }

  try {
    const svar = await utfør(request, handling, skjema.data);
    const resultat: KorrigeringActionData = erAvvisning(svar)
      ? { type: "feil", melding: svar.melding }
      : handling === "forhandsvis"
        ? { type: "forhandsvisning", forhandsvisning: svar }
        : { type: "korrigert", korrigering: svar };
    return resultat;
  } catch (feil) {
    return tekniskFeilSvar(feil, { kontekst: "korrigere sak", sakId: skjema.data.sakId, request });
  }
}

async function utfør(
  request: Request,
  handling: "forhandsvis" | "korriger",
  skjema: Korrigeringsskjema,
) {
  if (skalBrukeMockdata) {
    return handling === "forhandsvis"
      ? forhandsvisMockKorrigering(request, skjema)
      : mockKorriger(request, skjema);
  }
  const token = await getBackendOboToken(request);
  return handling === "forhandsvis"
    ? forhandsvisKorrigering(token, skjema)
    : korriger(token, skjema);
}
