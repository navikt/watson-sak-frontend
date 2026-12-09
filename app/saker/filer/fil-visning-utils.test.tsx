import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ÅpneFilKnapp } from "./fil-visning-utils";

vi.mock("~/analytics/analytics", () => ({ sporHendelse: vi.fn() }));

const fil = { id: "fil-1", filnavn: "rapport.docx", pdfStatus: "IKKE_AKTUELL" as const };

describe("ÅpneFilKnapp", () => {
  afterEach(() => vi.restoreAllMocks());

  it("åpner originalfilen når PDF-visning ikke er aktuell", () => {
    const åpneVindu = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<ÅpneFilKnapp fil={fil} sakId="SAK-1" visPdfForhandsvisning />);

    fireEvent.click(screen.getByRole("button", { name: "Åpne rapport.docx" }));

    expect(åpneVindu).toHaveBeenCalledWith(
      "/api/saker/SAK-1/filer/fil-1",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it.each(["KLAR", "IKKE_GENERERT"] as const)("åpner PDF når status er %s", (pdfStatus) => {
    const åpneVindu = vi.spyOn(window, "open").mockImplementation(() => null);
    render(<ÅpneFilKnapp fil={{ ...fil, pdfStatus }} sakId="SAK-1" visPdfForhandsvisning />);

    fireEvent.click(screen.getByRole("button", { name: "Vis som PDF: rapport.docx" }));

    expect(åpneVindu).toHaveBeenCalledWith(
      "/api/saker/SAK-1/filer/fil-1/pdf",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("viser at PDF-en lages mens status er VENTER", () => {
    const åpneVindu = vi.spyOn(window, "open").mockImplementation(() => null);
    render(
      <ÅpneFilKnapp fil={{ ...fil, pdfStatus: "VENTER" }} sakId="SAK-1" visPdfForhandsvisning />,
    );
    const knapp = screen.getByRole("button", { name: "Lager PDF …: rapport.docx" });

    expect(knapp.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(knapp);
    expect(åpneVindu).not.toHaveBeenCalled();
  });

  it.each(["FEILET", "IKKE_STOTTET"] as const)(
    "deaktiverer knappen med forklaring når status er %s",
    (pdfStatus) => {
      const åpneVindu = vi.spyOn(window, "open").mockImplementation(() => null);
      render(<ÅpneFilKnapp fil={{ ...fil, pdfStatus }} sakId="SAK-1" visPdfForhandsvisning />);
      const knapp = screen.getByRole("button", {
        name: "Kan ikke vises i nettleseren: rapport.docx",
      });

      expect(knapp.getAttribute("aria-disabled")).toBe("true");
      fireEvent.click(knapp);
      expect(åpneVindu).not.toHaveBeenCalled();
    },
  );

  it("åpner originalfilen uavhengig av PDF-status når flagget er av", () => {
    const åpneVindu = vi.spyOn(window, "open").mockImplementation(() => null);
    render(
      <ÅpneFilKnapp
        fil={{ ...fil, pdfStatus: "VENTER" }}
        sakId="SAK-1"
        visPdfForhandsvisning={false}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Åpne rapport.docx" }));

    expect(åpneVindu).toHaveBeenCalledWith(
      "/api/saker/SAK-1/filer/fil-1",
      "_blank",
      "noopener,noreferrer",
    );
  });
});
