import { data } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { hentInnloggetBruker, type InnloggetBruker } from "~/auth/innlogget-bruker.server";
import { skalBrukeMockdata } from "~/config/env.server";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { hentAlleFeatureFlagg } from "~/feature-toggling/utils.server";
import {
  erTekniskFeil,
  loggTekniskFeil,
  tekniskFeilSvar,
} from "~/feilhåndtering/teknisk-feil.server";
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
async function krevKorrigeringstilgang(request: Request): Promise<InnloggetBruker> {
  const bruker = await hentInnloggetBruker({ request });
  const featureFlagg = await hentAlleFeatureFlagg(bruker.navIdent);
  if (!featureFlagg[FeatureFlagg.KORRIGERING]) {
    throw data("Siden finnes ikke.", { status: 404 });
  }
  if (!bruker.kanKorrigere) {
    throw data("Du har ikke tilgang til å korrigere saker.", { status: 403 });
  }
  return bruker;
}

type LoaderData = {
  sakId: string | null;
  grunnlag: Korrigeringsgrunnlag | null;
  /** Kjent tilstand som vises til brukeren, for eksempel at saken ikke finnes. */
  feil: string | null;
  /** Teknisk feil, logget med denne ID-en. */
  feilId: string | null;
};

export async function loader({ request }: Route.LoaderArgs): Promise<LoaderData> {
  await krevKorrigeringstilgang(request);
  const sakId = new URL(request.url).searchParams.get("sakId")?.trim() || null;
  const tom = { sakId, grunnlag: null, feil: null, feilId: null };
  if (!sakId) return tom;
  if (!SAK_ID.test(sakId)) return { ...tom, feil: "Saks-ID-en kan bare inneholde siffer." };

  try {
    const svar = skalBrukeMockdata
      ? hentMockKorrigeringsgrunnlag(request, Number(sakId))
      : await hentKorrigeringsgrunnlag(await getBackendOboToken(request), Number(sakId));
    return erAvvisning(svar) ? { ...tom, feil: svar.melding } : { ...tom, grunnlag: svar };
  } catch (feil) {
    // Kjente feil (redirect ved utlogging, 4xx) kastes videre. Tekniske feil vises på siden med feil-ID.
    if (!erTekniskFeil(feil)) throw feil;
    return {
      ...tom,
      feilId: loggTekniskFeil(feil, { kontekst: "hente sak for korrigering", sakId, request }),
    };
  }
}

export async function action({ request }: Route.ActionArgs) {
  const bruker = await krevKorrigeringstilgang(request);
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
    const svar = await utfør(request, handling, skjema.data, bruker.name);
    const resultat: KorrigeringActionData = erAvvisning(svar)
      ? { type: "feil", melding: svar.melding }
      : handling === "forhandsvis"
        ? { type: "forhandsvisning", forhandsvisning: svar, versjon: skjema.data.versjon }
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
  innloggetNavn: string,
) {
  if (skalBrukeMockdata) {
    return handling === "forhandsvis"
      ? forhandsvisMockKorrigering(request, skjema)
      : mockKorriger(request, skjema, innloggetNavn);
  }
  const token = await getBackendOboToken(request);
  return handling === "forhandsvis"
    ? forhandsvisKorrigering(token, skjema)
    : korriger(token, skjema);
}
