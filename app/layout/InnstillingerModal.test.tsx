import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTilbakemelding } from "~/tilbakemelding/TilbakemeldingContext";
import { REGISTRERTE_UNDERSOKELSER } from "~/tilbakemelding/undersokelser";
import type { Preferences } from "~/preferanser/PreferencesCookie";
import { InnstillingerModal } from "./InnstillingerModal";

vi.mock("~/tilbakemelding/TilbakemeldingContext", () => ({
  useTilbakemelding: vi.fn(),
}));

const preferences: Preferences = {
  sidebarKollapset: false,
  tema: "light",
  visVelkomstmelding: true,
  visInfopaneler: true,
};

const undersokelse = REGISTRERTE_UNDERSOKELSER[0];

describe("InnstillingerModal", () => {
  const onClose = vi.fn();
  const onPreferenceChange = vi.fn();
  const apneUndersokelse = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useTilbakemelding).mockReturnValue({
      manuellApning: null,
      tilgjengeligeForInnstillinger: [],
      apneUndersokelse,
      lukkManuellUndersokelse: vi.fn(),
    });
  });

  function renderModal() {
    return render(
      <InnstillingerModal
        erApen
        onClose={onClose}
        preferences={preferences}
        onPreferenceChange={onPreferenceChange}
      />,
    );
  }

  it("viser ikke tilbakemeldingsseksjonen uten tilgjengelige undersøkelser", () => {
    renderModal();

    expect(screen.queryByRole("heading", { name: "Tilbakemelding" })).toBeNull();
  });

  it("viser aktive undersøkelser og lukker modalen før undersøkelsen åpnes", () => {
    const ekstraUndersokelse = {
      ...undersokelse,
      surveyId: "ekstra-undersokelse",
      tittel: "Gi tilbakemelding på en annen funksjon",
      beskrivelse: "Fortell oss hva du synes om funksjonen.",
    };
    vi.mocked(useTilbakemelding).mockReturnValue({
      manuellApning: null,
      tilgjengeligeForInnstillinger: [undersokelse, ekstraUndersokelse],
      apneUndersokelse,
      lukkManuellUndersokelse: vi.fn(),
    });
    renderModal();

    expect(screen.getByRole("heading", { name: "Tilbakemelding" })).not.toBeNull();
    expect(screen.getByText(undersokelse.beskrivelse)).not.toBeNull();
    expect(screen.getByText(ekstraUndersokelse.beskrivelse)).not.toBeNull();
    expect(screen.getByRole("button", { name: undersokelse.tittel })).not.toBeNull();
    expect(screen.getByRole("button", { name: ekstraUndersokelse.tittel })).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: undersokelse.tittel }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(apneUndersokelse).toHaveBeenCalledWith(undersokelse.surveyId);
    expect(onClose.mock.invocationCallOrder[0]).toBeLessThan(
      apneUndersokelse.mock.invocationCallOrder[0],
    );
  });
});
