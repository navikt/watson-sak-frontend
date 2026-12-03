import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { useAlleFeatureFlagg } from "~/feature-toggling/useFeatureFlagg";
import { hentUndersokelserForInnstillinger, nullstillUndersokelseLagring } from "./undersokelser";

type ManuellApning = { surveyId: string; sekvens: number } | null;

type TilbakemeldingContextVerdi = {
  manuellApning: ManuellApning;
  tilgjengeligeForInnstillinger: ReturnType<typeof hentUndersokelserForInnstillinger>;
  apneUndersokelse: (surveyId: string) => void;
  lukkManuellUndersokelse: () => void;
};

const standardverdi: TilbakemeldingContextVerdi = {
  manuellApning: null,
  tilgjengeligeForInnstillinger: [],
  apneUndersokelse: () => {},
  lukkManuellUndersokelse: () => {},
};

const TilbakemeldingContext = createContext(standardverdi);

export function TilbakemeldingProvider({ children }: { children: React.ReactNode }) {
  const featureFlagg = useAlleFeatureFlagg();
  const tilgjengeligeForInnstillinger = useMemo(
    () => hentUndersokelserForInnstillinger(featureFlagg),
    [featureFlagg],
  );
  const [manuellApning, setManuellApning] = useState<ManuellApning>(null);
  const sekvens = useRef(0);

  const apneUndersokelse = useCallback((surveyId: string) => {
    nullstillUndersokelseLagring(
      surveyId,
      typeof window !== "undefined" ? window.localStorage : null,
    );
    sekvens.current += 1;
    setManuellApning({ surveyId, sekvens: sekvens.current });
  }, []);

  const lukkManuellUndersokelse = useCallback(() => {
    setManuellApning(null);
  }, []);

  const verdi = useMemo(
    () => ({
      manuellApning,
      tilgjengeligeForInnstillinger,
      apneUndersokelse,
      lukkManuellUndersokelse,
    }),
    [manuellApning, tilgjengeligeForInnstillinger, apneUndersokelse, lukkManuellUndersokelse],
  );

  return <TilbakemeldingContext.Provider value={verdi}>{children}</TilbakemeldingContext.Provider>;
}

export function useTilbakemelding() {
  return useContext(TilbakemeldingContext);
}
