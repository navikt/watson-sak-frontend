import { useCallback, useEffect, useState } from "react";
import { MAL_NAVN, type MalId } from "./dokument/maler";

export type SistBruktMal = { malId: MalId; erStraffesak: boolean };

const NØKKEL = "watson:sist-brukte-maler";
const MAKS_ANTALL = 3;

function erGyldig(verdi: unknown): verdi is SistBruktMal {
  if (typeof verdi !== "object" || verdi === null) return false;
  const { malId, erStraffesak } = verdi as Record<string, unknown>;
  return (
    typeof malId === "string" && Object.hasOwn(MAL_NAVN, malId) && typeof erStraffesak === "boolean"
  );
}

function les(): SistBruktMal[] {
  try {
    const lagret: unknown = JSON.parse(window.localStorage.getItem(NØKKEL) ?? "[]");
    return Array.isArray(lagret) ? lagret.filter(erGyldig).slice(0, MAKS_ANTALL) : [];
  } catch {
    // Ugyldig JSON eller blokkert localStorage: start med tom liste
    return [];
  }
}

/**
 * Husker de sist brukte malene i nettleseren til saksbehandleren.
 * Lagrer bare mal-ID og straffesak-valg, ingen saks- eller personopplysninger.
 */
export function useSistBrukteMaler() {
  const [sistBrukte, setSistBrukte] = useState<SistBruktMal[]>([]);

  // Leses etter mount, slik at server- og klientrendering gir samme HTML
  useEffect(() => {
    setSistBrukte(les());
  }, []);

  const registrer = useCallback((valg: SistBruktMal) => {
    const oppdatert = [
      valg,
      ...les().filter((mal) => mal.malId !== valg.malId || mal.erStraffesak !== valg.erStraffesak),
    ].slice(0, MAKS_ANTALL);
    setSistBrukte(oppdatert);
    try {
      window.localStorage.setItem(NØKKEL, JSON.stringify(oppdatert));
    } catch {
      // Ignorer hvis nettleseren blokkerer localStorage
    }
  }, []);

  return { sistBrukte, registrer };
}
