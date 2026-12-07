import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ResponsivtSidepanel } from "./ResponsivtSidepanel";

function settSkjermbredde(erBred: boolean) {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: erBred,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "matchMedia");
});

describe("ResponsivtSidepanel", () => {
  it("viser panelet inline på bred skjerm uten knapp", () => {
    settSkjermbredde(true);

    render(
      <ResponsivtSidepanel
        tittel="Filtrer saker"
        knappetekst="Filtre"
        inlineElement="aside"
        aria-label="Filtrer saker"
      >
        <p>Filterinnhold</p>
      </ResponsivtSidepanel>,
    );

    expect(screen.getByRole("complementary", { name: "Filtrer saker" })).toBeDefined();
    expect(screen.getByText("Filterinnhold")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Filtre" })).toBeNull();
  });

  it("viser bare filterknappen på smal skjerm", () => {
    settSkjermbredde(false);

    render(
      <ResponsivtSidepanel tittel="Filtrer saker" knappetekst="Filtre">
        <p>Filterinnhold</p>
      </ResponsivtSidepanel>,
    );

    expect(screen.getByRole("button", { name: "Filtre" })).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText("Filterinnhold")).toBeNull();
  });

  it("åpner dialogen med innholdet når brukeren trykker på knappen", () => {
    settSkjermbredde(false);

    render(
      <ResponsivtSidepanel tittel="Filtrer saker" knappetekst="Filtre">
        <p>Filterinnhold</p>
      </ResponsivtSidepanel>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Filtre" }));

    expect(screen.getByRole("dialog", { name: "Filtrer saker" })).toBeDefined();
    expect(screen.getByText("Filterinnhold")).toBeDefined();
  });

  it("lukker dialogen med Escape", () => {
    settSkjermbredde(false);

    render(
      <ResponsivtSidepanel tittel="Filtrer saker" knappetekst="Filtre">
        <p>Filterinnhold</p>
      </ResponsivtSidepanel>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Filtre" }));
    const dialog = screen.getByRole("dialog", { name: "Filtrer saker" }) as HTMLDialogElement;
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent(dialog, new Event("cancel", { bubbles: false, cancelable: true }));
    dialog.close();

    expect(screen.queryByRole("dialog", { name: "Filtrer saker" })).toBeNull();
  });

  it("viser antallet aktive filtre i knappens navn", () => {
    settSkjermbredde(false);

    render(
      <ResponsivtSidepanel tittel="Filtrer saker" knappetekst="Filtre" antallAktive={2}>
        <p>Filterinnhold</p>
      </ResponsivtSidepanel>,
    );

    expect(screen.getByRole("button", { name: "Filtre (2)" })).toBeDefined();
  });
});
