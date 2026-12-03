import { useEffect, useRef, useState } from "react";
import { LumiSurveyDock } from "@navikt/lumi-survey";
import { ErrorBoundary } from "react-error-boundary";
import { unstable_useRoute, useLocation } from "react-router";
import { RouteConfig } from "~/routeConfig";
import { useAlleFeatureFlagg } from "~/feature-toggling/useFeatureFlagg";
import { REGISTRERTE_UNDERSOKELSER, finnNesteAutomatiskeUndersokelse } from "./undersokelser";
import { useTilbakemelding } from "./TilbakemeldingContext";

const ingenBrukerAktivitet = {
  harEgneSaker: false,
  harOpprettetSak: false,
  harFlyttetSak: false,
};

export function LumiUndersokelser() {
  const [erMontert, setErMontert] = useState(false);
  const { pathname } = useLocation();
  const featureFlagg = useAlleFeatureFlagg();
  const { loaderData } = unstable_useRoute("root");
  const brukerAktivitet = loaderData?.brukerAktivitet ?? ingenBrukerAktivitet;
  const { manuellApning, lukkManuellUndersokelse } = useTilbakemelding();
  const forrigePathname = useRef(pathname);

  useEffect(() => {
    setErMontert(true);
  }, []);

  useEffect(() => {
    if (forrigePathname.current !== pathname) {
      forrigePathname.current = pathname;
      if (manuellApning) {
        lukkManuellUndersokelse();
      }
    }
  }, [pathname, manuellApning, lukkManuellUndersokelse]);

  if (!erMontert) {
    return null;
  }

  const aktiv = manuellApning
    ? REGISTRERTE_UNDERSOKELSER.find(
        (undersokelse) =>
          undersokelse.surveyId === manuellApning.surveyId &&
          featureFlagg[undersokelse.featureFlagg] === true,
      )
    : finnNesteAutomatiskeUndersokelse({
        featureFlagg,
        kontekst: { pathname, aktivitet: brukerAktivitet },
        storage: window.localStorage,
      });

  if (!aktiv) {
    return null;
  }

  return (
    <ErrorBoundary fallback={null}>
      <LumiSurveyDock
        key={manuellApning ? `${aktiv.surveyId}-manuell-${manuellApning.sekvens}` : aktiv.surveyId}
        surveyId={aktiv.surveyId}
        survey={aktiv.survey}
        transport={{ endpoint: RouteConfig.API.LUMI_FEEDBACK }}
        behavior={{
          storageStrategy: "localStorage",
          dismissCooldownDays: 0,
          hideMinimizedButton: true,
          initialOpen: true,
          collectLocation: false,
          showPersonalDataNotice: true,
          personalDataNotice:
            "Ikke skriv personopplysninger eller opplysninger som kan identifisere en sak eller en person.",
        }}
        events={{
          onReset: () => {
            if (manuellApning) {
              lukkManuellUndersokelse();
            }
          },
        }}
      />
    </ErrorBoundary>
  );
}
