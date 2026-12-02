import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { AlleredeFlyttetModal } from "./AlleredeFlyttetModal";
import type { MigreringKandidat } from "./types";

const { fetcherMock, revalidateMock } = vi.hoisted(() => ({
  fetcherMock: {
    state: "idle" as "idle" | "submitting" | "loading",
    data: undefined as unknown,
    submit: vi.fn((_formData: FormData, _options: { method: "post" }) => undefined),
  },
  revalidateMock: vi.fn(),
}));

vi.mock("react-router", () => ({
  useFetcher: () => fetcherMock,
  useRevalidator: () => ({ revalidate: revalidateMock }),
}));

const kandidat: MigreringKandidat = {
  kandidatId: "UTREDNING:100245",
  kilde: "UTREDNING",
  legacyKilde: "UTREDNING",
  pid: "100245",
  legacyPid: "100245",
  kategori: "TIPS_RESTANSE",
  navn: "Ada Eksempel",
  ansvar: { type: "BEKREFTET", navIdent: "L999999" },
  vurdering: "MULIG_KANDIDAT",
  ekskluderFraStatistikk: false,
  fase: "Utredning",
  begrunnelse: "Eksempel",
  kildefelter: [],
  personIdent: "12345678901",
  migreringsstatus: "IKKE_PABEGYNT",
};

const forhandsvisning = {
  sakId: 100482,
  navn: "Ada Eksempel",
  personIdent: "12345678901",
  opprettet: "2025-03-04T12:00:00Z",
  nyOpprettet: "2023-01-15",
  legacyPid: null,
  nyLegacyPid: "100245",
};

function modal(onLukk = vi.fn()) {
  return <AlleredeFlyttetModal kandidat={kandidat} onLukk={onLukk} />;
}

async function oppdaterSvar(rerender: (ui: ReactNode) => void, data: unknown) {
  await act(async () => {
    fetcherMock.state = "idle";
    fetcherMock.data = data;
    rerender(modal());
  });
}

async function finnSak(view: ReturnType<typeof render>) {
  fireEvent.change(screen.getByRole("textbox", { name: "Saks-ID i Watson Sak" }), {
    target: { value: "100482" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Finn sak" }));
  });
  expect(fetcherMock.submit).toHaveBeenCalledOnce();
  expect(fetcherMock.submit.mock.calls[0][0].get("intent")).toBe("finn-allerede-flyttet");
  return view;
}

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("AlleredeFlyttetModal", () => {
  beforeEach(() => {
    fetcherMock.state = "idle";
    fetcherMock.data = undefined;
    fetcherMock.submit.mockClear();
    revalidateMock.mockClear();
  });

  it("viser 404 som feltfeil i søkesteget", async () => {
    const view = render(modal());
    await finnSak(view);
    await oppdaterSvar(view.rerender, {
      ok: false,
      intent: "finn-allerede-flyttet",
      status: 404,
    });

    expect(screen.getByText("Fant ikke saken. Kontroller saks-ID og prøv igjen.")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Marker som allerede flyttet" })).not.toBeNull();
  });

  it("viser forhåndsvisningstabellen og kvittering etter lagring", async () => {
    const view = render(modal());
    await finnSak(view);
    await oppdaterSvar(view.rerender, {
      ok: true,
      intent: "finn-allerede-flyttet",
      data: forhandsvisning,
    });

    const kontrolloverskrift = screen.getByRole("heading", {
      name: "Kontroller før du oppdaterer",
    });
    expect(kontrolloverskrift).not.toBeNull();
    expect(document.activeElement).toBe(kontrolloverskrift);
    expect(screen.getByRole("heading", { name: "Sak 100482 · Ada Eksempel" })).not.toBeNull();
    expect(screen.getByText("Fødsels- eller d-nummer: 123456 78901")).not.toBeNull();
    expect(screen.getByText("04.03.2025")).not.toBeNull();
    expect(screen.getByText("15.01.2023")).not.toBeNull();
    expect(screen.getByText("Ikke registrert")).not.toBeNull();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oppdater og marker som flyttet" }));
    });
    expect(fetcherMock.submit.mock.calls[1][0].get("intent")).toBe("lagre-allerede-flyttet");
    await oppdaterSvar(view.rerender, { ok: true, intent: "lagre-allerede-flyttet" });

    const kvitteringsoverskrift = screen.getByRole("heading", { name: "Saken er oppdatert" });
    expect(kvitteringsoverskrift).not.toBeNull();
    expect(document.activeElement).toBe(kvitteringsoverskrift);
    expect(
      screen.getByText(
        "«Opprettet» er satt til 15.01.2023 og PID er satt til 100245 fra Access. Saken er merket som «Allerede flyttet».",
      ),
    ).not.toBeNull();
    expect(revalidateMock).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Tilbake til sakslista" })).not.toBeNull();
  });

  it("viser teknisk usikkert utfall med feil-ID etter lagring", async () => {
    const view = render(modal());
    await finnSak(view);
    await oppdaterSvar(view.rerender, {
      ok: true,
      intent: "finn-allerede-flyttet",
      data: forhandsvisning,
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oppdater og marker som flyttet" }));
    });

    await oppdaterSvar(view.rerender, {
      ok: false,
      feil: "Det oppstod en teknisk feil.",
      feilId: "feil-502",
      teknisk: true,
      usikker: true,
    });

    expect(screen.getByText("Vi vet ikke om saken ble koblet")).not.toBeNull();
    expect(screen.getByText("feil-502")).not.toBeNull();
    expect(screen.getByRole("heading", { name: "Kontroller før du oppdaterer" })).not.toBeNull();
  });

  it("lukker ikke modalen med Escape mens lagring pågår", async () => {
    const onLukk = vi.fn();
    const view = render(modal(onLukk));
    await finnSak(view);
    await oppdaterSvar(view.rerender, {
      ok: true,
      intent: "finn-allerede-flyttet",
      data: forhandsvisning,
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oppdater og marker som flyttet" }));
      fetcherMock.state = "submitting";
      view.rerender(modal(onLukk));
    });

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape", code: "Escape" });

    expect(onLukk).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).not.toBeNull();
  });

  it("viser hentefeil, ikke usikker lagring, når «Finn sak» feiler teknisk", async () => {
    const view = render(modal());
    await finnSak(view);

    await oppdaterSvar(view.rerender, {
      ok: false,
      feil: "Det oppstod en teknisk feil.",
      feilId: "feil-504",
      teknisk: true,
      usikker: true,
    });

    expect(screen.getByText("Vi fikk ikke hentet saken")).not.toBeNull();
    expect(screen.queryByText("Vi vet ikke om saken ble koblet")).toBeNull();
  });

  it("utelater dato fra kvitteringen når Access-datoen beholdes", async () => {
    const view = render(modal());
    await finnSak(view);
    await oppdaterSvar(view.rerender, {
      ok: true,
      intent: "finn-allerede-flyttet",
      data: { ...forhandsvisning, nyOpprettet: null },
    });
    expect(screen.getByText("Beholdes")).not.toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Oppdater og marker som flyttet" }));
    });
    await oppdaterSvar(view.rerender, { ok: true, intent: "lagre-allerede-flyttet" });

    expect(
      screen.getByText(
        "PID er satt til 100245 fra Access. Saken er merket som «Allerede flyttet».",
      ),
    ).not.toBeNull();
  });
});
