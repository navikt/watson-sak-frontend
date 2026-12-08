import { describe, expect, it } from "vitest";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { RouteConfig } from "~/routeConfig";
import { INGEN_BRUKERAKTIVITET } from "./aktivitet";
import { SURVEY_ID_PILOT } from "./survey-ider";
import { watsonSakPilotSurvey } from "./surveys/watson-sak-pilot";
import {
  erHovedmenySide,
  erUndersokelseAvvist,
  finnNesteAutomatiskeUndersokelse,
  harAktivUndersokelseFlagg,
  harRelevantBrukeraktivitet,
  hentUndersokelserForInnstillinger,
  lumiLagringsnokkel,
  nullstillUndersokelseLagring,
  type RegistrertUndersokelse,
} from "./undersokelser";

function lagMinneStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

describe("erHovedmenySide", () => {
  it.each([
    RouteConfig.INDEX,
    RouteConfig.MINE_SAKER,
    RouteConfig.FORDELING,
    RouteConfig.ALLE_SAKER,
    RouteConfig.REGISTRER_SAK,
    RouteConfig.STATISTIKK,
    RouteConfig.MIGRERING,
    "/mine-saker/",
  ])("returnerer true for hovedmenyside %s", (sti) => {
    expect(erHovedmenySide(sti)).toBe(true);
  });

  it.each([
    "/saker/123",
    "/saker/123/dokumenter/456",
    RouteConfig.SØK,
    RouteConfig.VARSLER,
    RouteConfig.PERSONVERN,
  ])("returnerer false for side utenfor hovedmenyen (%s)", (sti) => {
    expect(erHovedmenySide(sti)).toBe(false);
  });
});

describe("harRelevantBrukeraktivitet", () => {
  it("returnerer false når ingen aktivitetskriterier er oppfylt", () => {
    expect(harRelevantBrukeraktivitet(INGEN_BRUKERAKTIVITET)).toBe(false);
  });

  it("returnerer true når kun harEgneSaker er true (ELLER)", () => {
    expect(harRelevantBrukeraktivitet({ ...INGEN_BRUKERAKTIVITET, harEgneSaker: true })).toBe(true);
  });

  it("returnerer true når kun harOpprettetSak er true (ELLER)", () => {
    expect(harRelevantBrukeraktivitet({ ...INGEN_BRUKERAKTIVITET, harOpprettetSak: true })).toBe(
      true,
    );
  });

  it("returnerer true når kun harFlyttetSak er true (ELLER)", () => {
    expect(harRelevantBrukeraktivitet({ ...INGEN_BRUKERAKTIVITET, harFlyttetSak: true })).toBe(
      true,
    );
  });
});

describe("finnNesteAutomatiskeUndersokelse", () => {
  const aktivBruker = { harEgneSaker: true, harOpprettetSak: false, harFlyttetSak: false };

  it("returnerer pilot-undersøkelsen når flagg er på, bruker er aktiv og på hovedmenyside", () => {
    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: true },
      kontekst: { pathname: RouteConfig.MINE_SAKER, aktivitet: aktivBruker },
      storage: lagMinneStorage(),
    });

    expect(resultat?.surveyId).toBe(SURVEY_ID_PILOT);
  });

  it("returnerer null når Unleash-flagget er av", () => {
    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: false },
      kontekst: { pathname: RouteConfig.MINE_SAKER, aktivitet: aktivBruker },
      storage: lagMinneStorage(),
    });

    expect(resultat).toBeNull();
  });

  it("returnerer null inne på en enkeltsak", () => {
    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: true },
      kontekst: { pathname: "/saker/42", aktivitet: aktivBruker },
      storage: lagMinneStorage(),
    });

    expect(resultat).toBeNull();
  });

  it("returnerer null når bruker mangler relevant aktivitet", () => {
    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: true },
      kontekst: { pathname: RouteConfig.INDEX, aktivitet: INGEN_BRUKERAKTIVITET },
      storage: lagMinneStorage(),
    });

    expect(resultat).toBeNull();
  });

  it("returnerer null når undersøkelsen allerede er lukket eller besvart i localStorage", () => {
    const storage = lagMinneStorage({ [lumiLagringsnokkel(SURVEY_ID_PILOT)]: "1700000000000" });

    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: true },
      kontekst: { pathname: RouteConfig.INDEX, aktivitet: aktivBruker },
      storage,
    });

    expect(resultat).toBeNull();
  });

  it("velger neste kvalifiserte undersøkelse når flere surveys er aktive samtidig og første er avvist", () => {
    const toUndersokelser: RegistrertUndersokelse[] = [
      {
        surveyId: "survey-1",
        tittel: "Første",
        beskrivelse: "Første",
        featureFlagg: FeatureFlagg.LUMI_UNDERSOKELSE,
        survey: watsonSakPilotSurvey,
        skalVisesAutomatisk: () => true,
        kanApnesFraInnstillinger: true,
      },
      {
        surveyId: "survey-2",
        tittel: "Andre",
        beskrivelse: "Andre",
        featureFlagg: FeatureFlagg.LUMI_UNDERSOKELSE,
        survey: watsonSakPilotSurvey,
        skalVisesAutomatisk: () => true,
        kanApnesFraInnstillinger: true,
      },
    ];
    const storage = lagMinneStorage({ [lumiLagringsnokkel("survey-1")]: "1" });

    const resultat = finnNesteAutomatiskeUndersokelse({
      featureFlagg: { [FeatureFlagg.LUMI_UNDERSOKELSE]: true },
      kontekst: { pathname: RouteConfig.INDEX, aktivitet: aktivBruker },
      storage,
      undersokelser: toUndersokelser,
    });

    expect(resultat?.surveyId).toBe("survey-2");
  });
});

describe("hjelpere for flagg, innstillinger og lagring", () => {
  it("harAktivUndersokelseFlagg og hentUndersokelserForInnstillinger følger Unleash-flagg", () => {
    expect(harAktivUndersokelseFlagg({ [FeatureFlagg.LUMI_UNDERSOKELSE]: false })).toBe(false);
    expect(harAktivUndersokelseFlagg({ [FeatureFlagg.LUMI_UNDERSOKELSE]: true })).toBe(true);
    expect(hentUndersokelserForInnstillinger({ [FeatureFlagg.LUMI_UNDERSOKELSE]: false })).toEqual(
      [],
    );
    expect(
      hentUndersokelserForInnstillinger({ [FeatureFlagg.LUMI_UNDERSOKELSE]: true }).map(
        (u) => u.surveyId,
      ),
    ).toEqual([SURVEY_ID_PILOT]);
  });

  it("nullstillUndersokelseLagring fjerner dismissed-nøkkelen for surveyen", () => {
    const storage = lagMinneStorage({ [lumiLagringsnokkel(SURVEY_ID_PILOT)]: "1" });
    expect(erUndersokelseAvvist(SURVEY_ID_PILOT, storage)).toBe(true);

    nullstillUndersokelseLagring(SURVEY_ID_PILOT, storage);

    expect(erUndersokelseAvvist(SURVEY_ID_PILOT, storage)).toBe(false);
  });
});

describe("kompatibilitet med @navikt/lumi-survey", () => {
  it("bruker samme localStorage-nøkkel som LumiSurveyDock", async () => {
    // Nøkkelen er ikke eksportert fra biblioteket. Feiler denne testen etter en oppgradering,
    // må lumiLagringsnokkel oppdateres, ellers slutter gjenåpning fra innstillinger å virke.
    const { readFile } = await import("node:fs/promises");
    const { createRequire } = await import("node:module");
    const require = createRequire(import.meta.url);
    const bibliotek = await readFile(require.resolve("@navikt/lumi-survey"), "utf8");

    expect(bibliotek).toContain("`lumi-dismissed-${surveyId}`");
    expect(lumiLagringsnokkel("x")).toBe("lumi-dismissed-x");
  });
});
