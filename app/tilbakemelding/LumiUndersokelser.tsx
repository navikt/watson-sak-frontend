import { useEffect, useMemo, useRef, useState } from "react";
import { LumiSurveyDock } from "@navikt/lumi-survey";
import { ErrorBoundary } from "react-error-boundary";
import { unstable_useRoute, useLocation } from "react-router";
import { RouteConfig } from "~/routeConfig";
import { useAlleFeatureFlagg } from "~/feature-toggling/useFeatureFlagg";
import { REGISTRERTE_UNDERSOKELSER, finnNesteAutomatiskeUndersokelse } from "./undersokelser";
import { INGEN_BRUKERAKTIVITET } from "./aktivitet";
import { useTilbakemelding } from "./TilbakemeldingContext";

export function LumiUndersokelser() {
  const [erMontert, setErMontert] = useState(false);
  const { pathname } = useLocation();
  const featureFlagg = useAlleFeatureFlagg();
  const { loaderData } = unstable_useRoute("root");
  const brukerAktivitet = loaderData?.brukerAktivitet ?? INGEN_BRUKERAKTIVITET;
  const { manuellApning, lukkManuellUndersokelse } = useTilbakemelding();
  const forrigePathname = useRef(pathname);
  const dockRef = useRef<HTMLDivElement>(null);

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

  const aktiv = useMemo(() => {
    if (!erMontert) {
      return null;
    }

    return manuellApning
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
  }, [erMontert, pathname, featureFlagg, brukerAktivitet, manuellApning]);

  useEffect(() => {
    if (!manuellApning) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const elementMedOverskrift = dockRef.current?.querySelector<HTMLElement>("[aria-labelledby]");
      const overskriftId = elementMedOverskrift?.getAttribute("aria-labelledby")?.split(/\s+/)[0];
      const overskrift = overskriftId ? document.getElementById(overskriftId) : null;
      overskrift?.focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [manuellApning?.sekvens]);

  if (!erMontert) {
    return null;
  }

  if (!aktiv) {
    return null;
  }

  return (
    <ErrorBoundary fallback={null}>
      <div ref={dockRef}>
        <LumiSurveyDock
          key={
            manuellApning ? `${aktiv.surveyId}-manuell-${manuellApning.sekvens}` : aktiv.surveyId
          }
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
      </div>
    </ErrorBoundary>
  );
}
