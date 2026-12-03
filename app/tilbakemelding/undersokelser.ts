import type { SurveyDocumentV1 } from "@navikt/lumi-survey";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { RouteConfig } from "~/routeConfig";
import type { BrukerAktivitet } from "./aktivitet";
import { SURVEY_ID_PILOT } from "./survey-ider";
import { watsonSakPilotSurvey } from "./surveys/watson-sak-pilot";

export type UndersokelseKontekst = {
  pathname: string;
  aktivitet: BrukerAktivitet;
};

export type RegistrertUndersokelse = {
  surveyId: string;
  tittel: string;
  beskrivelse: string;
  featureFlagg: FeatureFlagg;
  survey: SurveyDocumentV1;
  skalVisesAutomatisk: (kontekst: UndersokelseKontekst) => boolean;
  kanApnesFraInnstillinger: boolean;
};

/** De 7 sidene i hovedmenyen der automatiske brukerundersøkelser kan vises. */
const HOVEDMENY_STIER: ReadonlySet<string> = new Set([
  RouteConfig.INDEX,
  RouteConfig.MINE_SAKER,
  RouteConfig.FORDELING,
  RouteConfig.ALLE_SAKER,
  RouteConfig.REGISTRER_SAK,
  RouteConfig.STATISTIKK,
  RouteConfig.MIGRERING,
]);

export function erHovedmenySide(pathname: string): boolean {
  const normalisert = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return HOVEDMENY_STIER.has(normalisert);
}

/**
 * Returnerer true hvis saksbehandleren oppfyller minst ett aktivitetskriterium (ELLER):
 * har minst én egen sak (åpen eller avsluttet), har opprettet minst én sak, eller har
 * flyttet minst én sak (fra Access eller til neste steg).
 */
export function harRelevantBrukeraktivitet(aktivitet: BrukerAktivitet): boolean {
  return aktivitet.harEgneSaker || aktivitet.harOpprettetSak || aktivitet.harFlyttetSak;
}

/**
 * 🔴 Rød sone: Register over aktive og kommende Lumi-undersøkelser i prioritert rekkefølge.
 * Flere undersøkelser kan være slått på samtidig via hvert sitt Unleash-flagg; koordinatoren
 * viser høyst én automatisk om gangen.
 */
export const REGISTRERTE_UNDERSOKELSER: readonly RegistrertUndersokelse[] = [
  {
    surveyId: SURVEY_ID_PILOT,
    tittel: "Gi tilbakemelding på Watson Sak",
    beskrivelse: "Fortell oss hva du synes om Watson Sak.",
    featureFlagg: FeatureFlagg.LUMI_UNDERSOKELSE,
    survey: watsonSakPilotSurvey,
    skalVisesAutomatisk: ({ pathname, aktivitet }) =>
      erHovedmenySide(pathname) && harRelevantBrukeraktivitet(aktivitet),
    kanApnesFraInnstillinger: true,
  },
];

export function lumiLagringsnokkel(surveyId: string): string {
  return `lumi-dismissed-${surveyId}`;
}

export function finnRegistrertUndersokelse(
  surveyId: string,
  undersokelser: readonly RegistrertUndersokelse[] = REGISTRERTE_UNDERSOKELSER,
): RegistrertUndersokelse | undefined {
  return undersokelser.find((undersokelse) => undersokelse.surveyId === surveyId);
}

export function harAktivUndersokelseFlagg(
  featureFlagg: Partial<Record<FeatureFlagg, boolean>>,
  undersokelser: readonly RegistrertUndersokelse[] = REGISTRERTE_UNDERSOKELSER,
): boolean {
  return undersokelser.some((undersokelse) => featureFlagg[undersokelse.featureFlagg] === true);
}

export function hentUndersokelserForInnstillinger(
  featureFlagg: Partial<Record<FeatureFlagg, boolean>>,
  undersokelser: readonly RegistrertUndersokelse[] = REGISTRERTE_UNDERSOKELSER,
): RegistrertUndersokelse[] {
  return undersokelser.filter(
    (undersokelse) =>
      undersokelse.kanApnesFraInnstillinger && featureFlagg[undersokelse.featureFlagg] === true,
  );
}

export function erUndersokelseAvvist(
  surveyId: string,
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  if (!storage) {
    return false;
  }
  try {
    return storage.getItem(lumiLagringsnokkel(surveyId)) !== null;
  } catch {
    return false;
  }
}

export function nullstillUndersokelseLagring(
  surveyId: string,
  storage?: Pick<Storage, "removeItem"> | null,
): void {
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(lumiLagringsnokkel(surveyId));
  } catch {
    // Ignorer hvis nettleseren blokkerer localStorage
  }
}

/**
 * Velger første kvalifiserte undersøkelse som har aktivt feature-flagg og ikke allerede
 * er besvart eller lukket i nettleseren. Sikrer at flere samtidige surveys ikke overlapper.
 */
export function finnNesteAutomatiskeUndersokelse({
  featureFlagg,
  kontekst,
  storage,
  undersokelser = REGISTRERTE_UNDERSOKELSER,
}: {
  featureFlagg: Partial<Record<FeatureFlagg, boolean>>;
  kontekst: UndersokelseKontekst;
  storage?: Pick<Storage, "getItem"> | null;
  undersokelser?: readonly RegistrertUndersokelse[];
}): RegistrertUndersokelse | null {
  for (const undersokelse of undersokelser) {
    if (featureFlagg[undersokelse.featureFlagg] !== true) {
      continue;
    }
    if (!undersokelse.skalVisesAutomatisk(kontekst)) {
      continue;
    }
    if (erUndersokelseAvvist(undersokelse.surveyId, storage)) {
      continue;
    }
    return undersokelse;
  }
  return null;
}
