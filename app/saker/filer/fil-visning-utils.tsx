import { EyeIcon } from "@navikt/aksel-icons";
import { Button, Loader, Tooltip } from "@navikt/ds-react";
import { sporHendelse } from "~/analytics/analytics";
import { RouteConfig } from "~/routeConfig";
import type { FilResponse } from "./typer";

/**
 * Formaterer en ISO-tidsstempel-streng som en norsk dato (dag, kort måned, år).
 * Inneholder bevisst ikke klokkeslett — bruk et annet format om det trengs.
 */
export function formaterDato(isoString: string): string {
  return new Date(isoString).toLocaleDateString("nb-NO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

interface ÅpneFilKnappProps {
  fil: Pick<FilResponse, "id" | "filnavn" | "pdfStatus">;
  sakId: string;
  visPdfForhandsvisning: boolean;
}

/** Knapp som åpner/forhåndsviser en fil i en ny fane. Laster ikke ned filen til disk. */
export function ÅpneFilKnapp({ fil, sakId, visPdfForhandsvisning }: ÅpneFilKnappProps) {
  const visSomPdf =
    visPdfForhandsvisning && (fil.pdfStatus === "KLAR" || fil.pdfStatus === "IKKE_GENERERT");
  const venterPåPdf = visPdfForhandsvisning && fil.pdfStatus === "VENTER";
  const kanIkkeVise =
    visPdfForhandsvisning && (fil.pdfStatus === "FEILET" || fil.pdfStatus === "IKKE_STOTTET");
  const deaktivert = venterPåPdf || kanIkkeVise;
  const tooltip = venterPåPdf
    ? "Lager PDF …"
    : kanIkkeVise
      ? "Kan ikke vises i nettleseren"
      : visSomPdf
        ? "Vis som PDF"
        : undefined;
  const url = (visSomPdf ? RouteConfig.API.SAK_FIL_PDF : RouteConfig.API.SAK_FIL)
    .replace(":sakId", sakId)
    .replace(":filId", fil.id);

  function håndterÅpning() {
    if (deaktivert) return;
    sporHendelse("vedlegg åpnet");
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const knapp = (
    <Button
      type="button"
      variant="tertiary-neutral"
      size="xsmall"
      icon={venterPåPdf ? <Loader size="xsmall" aria-hidden /> : <EyeIcon aria-hidden />}
      aria-label={
        visSomPdf
          ? `Vis som PDF: ${fil.filnavn}`
          : venterPåPdf
            ? `Lager PDF …: ${fil.filnavn}`
            : kanIkkeVise
              ? `Kan ikke vises i nettleseren: ${fil.filnavn}`
              : `Åpne ${fil.filnavn}`
      }
      aria-disabled={deaktivert || undefined}
      className={deaktivert ? "cursor-not-allowed opacity-50" : undefined}
      onClick={håndterÅpning}
    />
  );

  return tooltip ? (
    <Tooltip content={tooltip} describesChild>
      {knapp}
    </Tooltip>
  ) : (
    knapp
  );
}
