import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, createRoutesStub, RouterProvider, useRouteError } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DokumentInnhold, DokumentNode } from "~/saker/filer/typer";
import { mockKodeverk } from "~/testing/mock-store/kodeverk.server";
import DokumentSide, { ErrorBoundary, loader } from "./DokumentSide.route";

const brukerstatus = vi.hoisted(() => ({ erLesebruker: false }));

vi.mock("~/config/env.server", () => ({
  skalBrukeMockdata: true,
  env: { ENVIRONMENT: "local-mock" },
}));

vi.mock("~/auth/innlogget-bruker.server", () => ({
  hentInnloggetBruker: async () => ({
    navIdent: "Z999999",
    name: "Test Saksbehandler",
    preferredUsername: "test@nav.no",
    enhet: "4812",
    erLesebruker: brukerstatus.erLesebruker,
  }),
}));

vi.mock("~/analytics/analytics", () => ({
  sporHendelse: vi.fn(),
}));

vi.mock("~/kodeverk/useKodeverk", () => ({
  useKodeverk: () => mockKodeverk,
}));

const innhold: DokumentInnhold = [{ type: "p", children: [{ text: "" }] }];

const dokumenter: DokumentNode[] = [
  {
    id: "1",
    tittel: "Saksframlegg",
    opprettetAv: "Ola",
    opprettetDato: "2026-02-10",
    endretAv: "Ola",
    endretDato: "2026-02-15",
    låsAv: null,
  },
  {
    id: "2",
    tittel: "Vedtak",
    opprettetAv: "Kari",
    opprettetDato: "2026-02-18",
    endretAv: "Kari",
    endretDato: "2026-02-20",
    låsAv: null,
  },
];

function renderSide(kanRedigere: boolean) {
  const Stub = createRoutesStub([
    {
      path: "/saker/:sakId/dokumenter/:docId",
      Component: DokumentSide,
      HydrateFallback: () => null,
      loader: () => ({
        dokument: {
          id: "1",
          tittel: "Saksframlegg",
          opprettetAv: "Ola",
          opprettetDato: "2026-02-10",
          innhold,
          endretAv: "Ola",
          endretDato: "2026-02-15",
          låsAv: null,
        },
        dokumenter,
        sakReferanse: "ABC-123",
        kanRedigere,
        variabelVerdier: {
          navn: "Ola Nordmann",
          fødselsnummer: "01010112345",
          saksnummer: "Sak 105",
          saksbehandler: "Test Saksbehandler",
          avdeling: "hu424t",
        },
      }),
    },
  ]);
  return render(<Stub initialEntries={["/saker/ABC-123/dokumenter/1"]} />);
}

describe("DokumentSide", () => {
  beforeEach(() => {
    brukerstatus.erLesebruker = false;
  });

  it.each(["direkte åpning", "omlasting"])(
    "viser Holmes-modal uten dokumentinnhold ved %s av dokumentlenke",
    async (handling) => {
      brukerstatus.erLesebruker = true;
      const dokumentLoader = vi.fn(loader);
      const router = createMemoryRouter(
        [
          {
            path: "/saker/:sakId/dokumenter/:docId",
            loader: (args) => dokumentLoader(args as never),
            Component: DokumentSide,
            ErrorBoundary: () => <ErrorBoundary error={useRouteError()} />,
            HydrateFallback: () => null,
          },
          { path: "/alle-saker", element: <h1>Alle saker</h1> },
        ],
        {
          initialEntries: [
            "/saker/42/dokumenter/3f2504e0-4f89-41d3-9a0c-0305e82c3301?sidepanel=kommentarer",
          ],
        },
      );
      render(<RouterProvider router={router} />);

      expect(
        await screen.findByRole("dialog", { name: "Du har ikke tilgang til saksdetaljer" }),
      ).toBeDefined();
      if (handling === "omlasting") {
        await act(async () => {
          await router.revalidate();
        });
        expect(dokumentLoader).toHaveBeenCalledTimes(2);
      }
      expect(screen.queryByLabelText("Dokumenttittel")).toBeNull();
      expect(screen.queryByRole("complementary")).toBeNull();
      expect(screen.getByText(/lesetilgang for Watson-Holmes/)).toBeDefined();

      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      expect(await screen.findByRole("heading", { name: "Alle saker" })).toBeDefined();
      expect(screen.queryByRole("dialog")).toBeNull();
    },
  );

  it("viser tilbakeknapp til saken", async () => {
    renderSide(true);

    const tilbake = await screen.findByRole("link", { name: "Tilbake til sak ABC-123" });
    expect(tilbake.getAttribute("href")).toBe("/saker/ABC-123");
  });

  it("viser dokumenttreet i sidepanelet uten at man må åpne noe", async () => {
    renderSide(true);

    const sidepanel = await screen.findByRole("complementary");
    expect(within(sidepanel).getByRole("link", { name: /Vedtak/ })).toBeDefined();
  });

  it("kan bytte hva sidepanelet viser via menyen i verktøylinja", async () => {
    renderSide(true);

    fireEvent.click(await screen.findByRole("button", { name: /Dokumenter/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Historikk" }));

    const sidepanel = screen.getByRole("complementary");
    expect(within(sidepanel).getByText("Ingen historikk ennå.")).toBeDefined();
    expect(within(sidepanel).queryByRole("link", { name: /Vedtak/ })).toBeNull();
  });

  it("viser variabler uten søkefelt når listen er kort", async () => {
    renderSide(true);

    fireEvent.click(await screen.findByRole("button", { name: /Dokumenter/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Variabler" }));

    const sidepanel = screen.getByRole("complementary");
    expect(within(sidepanel).getByText("Klikk for å sette inn i dokumentet")).toBeDefined();
    expect(
      within(sidepanel).getByRole("button", { name: "Sett inn variabelen Navn" }),
    ).toBeDefined();
    expect(within(sidepanel).queryByLabelText("Søk i variabler")).toBeNull();

    fireEvent.click(
      within(sidepanel).getByRole("button", { name: "Sett inn variabelen Fødselsnummer" }),
    );
    expect((await screen.findByText("01010112345")).className).toContain(
      "bg-ax-bg-accent-moderate",
    );
  });

  it("viser enhetsnavnet, ikke enhetskoden, i «avdeling»-variabelen", async () => {
    renderSide(true);

    fireEvent.click(await screen.findByRole("button", { name: /Dokumenter/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Variabler" }));

    const sidepanel = screen.getByRole("complementary");
    fireEvent.click(
      within(sidepanel).getByRole("button", { name: "Sett inn variabelen Avdeling" }),
    );

    expect(await screen.findByText("Nord")).toBeDefined();
    expect(screen.queryByText("hu424t")).toBeNull();
  });

  it("viser slett-knapp når man kan redigere", async () => {
    renderSide(true);

    expect(await screen.findByRole("button", { name: "Slett" })).toBeDefined();
  });

  it("åpner forhåndsvisning fra sidepanelmenyen", async () => {
    renderSide(true);

    fireEvent.click(await screen.findByRole("button", { name: /Dokumenter/ }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Forhåndsvisning" }));

    const sidepanel = screen.getByRole("complementary");
    expect(within(sidepanel).getByText("Genererer forhåndsvisning…")).toBeDefined();

    const skillelinje = screen.getByRole("separator", {
      name: "Endre bredde mellom editor og sidepanel",
    });
    expect(skillelinje).toBeDefined();

    fireEvent.keyDown(skillelinje, { key: "ArrowRight" });
    expect(skillelinje.getAttribute("aria-valuenow")).toBe("55");
  });

  it("kan endre bredden på sidepanelet uansett hvilken fane som er valgt", async () => {
    renderSide(true);

    const skillelinje = await screen.findByRole("separator", {
      name: "Endre bredde mellom editor og sidepanel",
    });
    expect(skillelinje.getAttribute("aria-valuenow")).toBe("75");

    fireEvent.keyDown(skillelinje, { key: "ArrowLeft" });
    expect(skillelinje.getAttribute("aria-valuenow")).toBe("70");
  });

  it("skjuler slett-knapp uten redigeringstilgang", async () => {
    renderSide(false);

    expect(await screen.findByRole("complementary")).toBeDefined();
    expect(screen.queryByRole("button", { name: "Slett" })).toBeNull();
  });

  it("henter dokumentet på nytt når fanen får fokus igjen", async () => {
    let kall = 0;
    const Stub = createRoutesStub([
      {
        path: "/saker/:sakId/dokumenter/:docId",
        Component: DokumentSide,
        HydrateFallback: () => null,
        loader: () => {
          kall += 1;
          return {
            dokument: {
              id: "1",
              tittel: kall === 1 ? "Saksframlegg" : "Endret i annen fane",
              opprettetAv: "Ola",
              opprettetDato: "2026-02-10",
              innhold,
              endretAv: "Ola",
              endretDato: "2026-02-15",
              låsAv: null,
            },
            dokumenter,
            sakReferanse: "ABC-123",
            kanRedigere: true,
            variabelVerdier: { navn: "Ola Nordmann", saksnummer: "Sak 105" },
          };
        },
      },
    ]);
    render(<Stub initialEntries={["/saker/ABC-123/dokumenter/1"]} />);

    const tittel = await screen.findByLabelText<HTMLInputElement>("Dokumenttittel");
    expect(tittel.value).toBe("Saksframlegg");

    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitFor(() => expect(tittel.value).toBe("Endret i annen fane"));
  });
});
