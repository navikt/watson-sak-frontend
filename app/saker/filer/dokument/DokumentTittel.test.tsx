import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DokumentTittel } from "./DokumentTittel";

describe("DokumentTittel", () => {
  it("autofokuserer og markerer tittelfeltet for et utitelt dokument", () => {
    render(<DokumentTittel tittel="Uten tittel" redigerbar onEndre={() => {}} />);

    const felt = screen.getByLabelText<HTMLInputElement>("Dokumenttittel");
    expect(felt).toBe(document.activeElement);
    expect(felt.selectionStart).toBe(0);
    expect(felt.selectionEnd).toBe("Uten tittel".length);
  });

  it("autofokuserer ikke når dokumentet allerede har en tittel", () => {
    render(<DokumentTittel tittel="Saksframlegg" redigerbar onEndre={() => {}} />);

    const felt = screen.getByLabelText("Dokumenttittel");
    expect(felt).not.toBe(document.activeElement);
  });

  it("rendrer tittelen som overskrift i lesemodus", () => {
    render(<DokumentTittel tittel="Vedtak" redigerbar={false} onEndre={() => {}} />);

    expect(screen.getByRole("heading", { level: 1, name: "Vedtak" })).toBeDefined();
    expect(screen.queryByLabelText("Dokumenttittel")).toBeNull();
  });

  it("viser ikke tegnteller for en vanlig tittel", () => {
    render(<DokumentTittel tittel="Saksframlegg" redigerbar onEndre={() => {}} />);

    expect(screen.queryByText("244 tegn igjen")).toBeNull();
  });

  it("viser antall tegn igjen når tittelen nærmer seg maksgrensen", () => {
    render(<DokumentTittel tittel={"a".repeat(200)} redigerbar onEndre={() => {}} />);

    expect(screen.getByText("55 tegn igjen", { selector: "p" })).toBeDefined();
  });

  it("viser tegn over maksgrensen med feilfarge og ugyldig tilstand", () => {
    render(<DokumentTittel tittel={"a".repeat(260)} redigerbar onEndre={() => {}} />);

    const teller = screen.getByText("5 tegn for mye", { selector: "p" });
    expect(teller.className).toContain("text-ax-text-danger-subtle");
    expect(screen.getByLabelText("Dokumenttittel").getAttribute("aria-invalid")).toBe("true");
  });

  it("viser ikke tegnteller i lesemodus selv om tittelen er lang", () => {
    const tittel = "a".repeat(260);
    render(<DokumentTittel tittel={tittel} redigerbar={false} onEndre={() => {}} />);

    expect(screen.getByRole("heading", { level: 1, name: tittel })).toBeDefined();
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByText("5 tegn for mye")).toBeNull();
  });
});
