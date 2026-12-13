import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { KorrigeringInnhold } from "./KorrigeringInnhold";
import type { Korrigering, KorrigeringActionData, Korrigeringsgrunnlag } from "./types";

const grunnlag: Korrigeringsgrunnlag = {
  sakId: 42,
  steg: "STRAFFERETTSLIG_VURDERING",
  status: "AKTIV",
  versjon: 3,
  muligeMalsteg: ["UTREDNING", "FORVALTNING"],
  sperre: null,
};

const forhandsvisning: Korrigering = {
  sakId: 42,
  fraSteg: "STRAFFERETTSLIG_VURDERING",
  tilSteg: "UTREDNING",
  nyStatus: "AKTIV",
  korrigerteHendelser: [
    {
      hendelseId: "00000000-0000-4000-8000-000000000001",
      hendelsestype: "SAK_STATUS_ENDRET",
      tidspunkt: "2026-12-01T10:00:00Z",
      gammeltSteg: "UTREDNING",
      nyttSteg: "FORVALTNING",
    },
  ],
  nullstilteResultater: ["FORVALTNINGSRESULTAT"],
  korrigeringHendelseId: null,
};

function vis(props: Partial<Parameters<typeof KorrigeringInnhold>[0]> = {}) {
  const action = vi.fn(() => null);
  const Stub = createRoutesStub([
    {
      path: "/admin/korrigering",
      action,
      Component: () => (
        <KorrigeringInnhold
          sakId="42"
          grunnlag={grunnlag}
          feil={null}
          svar={undefined}
          {...props}
        />
      ),
    },
  ]);
  render(<Stub initialEntries={["/admin/korrigering"]} />);
  return action;
}

describe("KorrigeringInnhold", () => {
  it("viser sakens steg og stegene den kan settes tilbake til", () => {
    vis();

    expect(screen.getByRole("heading", { level: 2, name: "Sak 42" })).toBeDefined();
    expect(screen.getByText(/Steg: Strafferettslig vurdering/)).toBeDefined();
    expect(screen.getByText("Sett saken tilbake til")).toBeDefined();
    expect(screen.getByRole("radio", { name: "Utredning" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Forvaltning" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Korriger saken" })).toBeNull();
  });

  it("viser sperren i stedet for skjemaet når saken ikke kan korrigeres", () => {
    vis({ grunnlag: { ...grunnlag, muligeMalsteg: [], sperre: "Saken er i bero" } });

    expect(screen.getByText("Saken er i bero")).toBeDefined();
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });

  it("viser forhåndsvisningen og bekreftelsesknappen", () => {
    const svar: KorrigeringActionData = {
      type: "forhandsvisning",
      forhandsvisning,
      versjon: 3,
    };
    vis({ svar });

    expect(screen.getByRole("heading", { name: "Dette skjer når du korrigerer" })).toBeDefined();
    expect(screen.getByText("Resultat av forvaltningen")).toBeDefined();
    expect(screen.getByRole("button", { name: "Korriger saken" })).toBeDefined();
  });

  it("skjuler bekreftelsen når skjemaet endres etter forhåndsvisningen", () => {
    const svar: KorrigeringActionData = {
      type: "forhandsvisning",
      forhandsvisning,
      versjon: 3,
    };
    vis({ svar });

    fireEvent.change(screen.getByLabelText("Begrunnelse"), { target: { value: "endret" } });

    expect(screen.queryByRole("button", { name: "Korriger saken" })).toBeNull();
  });

  it("skjuler bekreftelsen når saken har fått ny versjon siden forhåndsvisningen", () => {
    const svar: KorrigeringActionData = { type: "forhandsvisning", forhandsvisning, versjon: 2 };
    vis({ svar });

    expect(screen.queryByRole("button", { name: "Korriger saken" })).toBeNull();
  });

  it("viser feil-ID når saken ikke kunne hentes", () => {
    vis({ grunnlag: null, feilId: "abc12345" });

    expect(screen.getByText("Vi fikk ikke hentet saken")).toBeDefined();
    expect(screen.getByText(/abc12345/)).toBeDefined();
  });

  it("viser valideringsfeil ved feltene", () => {
    const svar: KorrigeringActionData = {
      type: "valideringsfeil",
      feil: { begrunnelse: "Du må skrive en begrunnelse" },
    };
    vis({ svar });

    expect(screen.getByText("Du må skrive en begrunnelse")).toBeDefined();
  });

  it("bekrefter korrigeringen", () => {
    const svar: KorrigeringActionData = {
      type: "korrigert",
      korrigering: {
        ...forhandsvisning,
        korrigeringHendelseId: "00000000-0000-4000-8000-000000000002",
      },
    };
    vis({ svar });

    expect(screen.getByRole("status").textContent).toContain(
      "Sak 42 er satt tilbake fra strafferettslig vurdering til utredning.",
    );
  });

  it("beholder skjemaet når et nytt svar kommer etter en bekreftet korrigering", () => {
    const korrigert: KorrigeringActionData = {
      type: "korrigert",
      korrigering: {
        ...forhandsvisning,
        korrigeringHendelseId: "00000000-0000-4000-8000-000000000002",
      },
    };
    let settSvar: (svar: KorrigeringActionData) => void = () => {};
    function Omslag() {
      const [svar, setSvar] = useState<KorrigeringActionData>(korrigert);
      settSvar = setSvar;
      return <KorrigeringInnhold sakId="42" grunnlag={grunnlag} feil={null} svar={svar} />;
    }
    const Stub = createRoutesStub([
      { path: "/admin/korrigering", action: () => null, Component: Omslag },
    ]);
    render(<Stub initialEntries={["/admin/korrigering"]} />);

    fireEvent.change(screen.getByLabelText("Begrunnelse"), { target: { value: "Ny korrigering" } });
    act(() => settSvar({ type: "forhandsvisning", forhandsvisning, versjon: 3 }));

    expect((screen.getByLabelText("Begrunnelse") as HTMLTextAreaElement).value).toBe(
      "Ny korrigering",
    );
  });
});
