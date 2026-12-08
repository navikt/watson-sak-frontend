import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Link, Outlet, RouterProvider, useBlocker } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { Saksliste } from "~/saker/saksliste/Saksliste";
import { HolmesSaksdetaljSperre } from "./HolmesSaksdetaljSperre";

function UlagredeEndringer() {
  const blocker = useBlocker(true);
  return (
    <>
      <Link to="/saker/201">Åpne en annen sak</Link>
      {blocker.state === "blocked" && <p>Bekreft ulagrede endringer</p>}
    </>
  );
}

function renderSperre(erLesebruker = true, harUlagredeEndringer = false) {
  const detaljLoader = vi.fn(() => null);
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <Outlet />
            <HolmesSaksdetaljSperre erLesebruker={erLesebruker} />
          </>
        ),
        children: [
          {
            path: "/alle-saker",
            element: (
              <>
                <h1>Alle saker</h1>
                {harUlagredeEndringer && <UlagredeEndringer />}
                <Link to="/statistikk">Statistikk</Link>
                <Link to="/saker/201/dokumenter/test">Dokument</Link>
                <Saksliste
                  tomTekst="Ingen saker"
                  rader={[
                    {
                      id: 201,
                      saksreferanse: "201",
                      detaljHref: "/saker/201",
                      navn: "Testperson",
                      kategori: null,
                      misbrukstyper: [],
                      steg: null,
                      status: null,
                      opprettet: "2026-01-01",
                      oppdatert: null,
                      saksbehandler: null,
                    },
                  ]}
                />
              </>
            ),
          },
          { path: "/statistikk", element: <h1>Statistikk</h1> },
          {
            path: "/saker/:sakId/*",
            loader: detaljLoader,
            element: <h1>Saksdetaljer</h1>,
          },
        ],
      },
    ],
    { initialEntries: ["/alle-saker?side=3&steg=OPPRETTET"] },
  );
  return { ...render(<RouterProvider router={router} />), router, detaljLoader };
}

describe("HolmesSaksdetaljSperre", () => {
  it.each(["lenke", "radklikk", "Enter", "mellomrom", "dokumentlenke"])(
    "viser forklaring uten å laste saksdata ved %s, og beholder siden etter OK",
    async (handling) => {
      const { router, detaljLoader } = renderSperre();
      const rad = screen.getByRole("row", { name: /201/ });
      if (handling === "lenke") fireEvent.click(screen.getByRole("link", { name: "201" }));
      else if (handling === "radklikk") fireEvent.click(screen.getByText("Testperson"));
      else if (handling === "dokumentlenke")
        fireEvent.click(screen.getByRole("link", { name: "Dokument" }));
      else fireEvent.keyDown(rad, { key: handling === "Enter" ? "Enter" : " " });

      expect(
        await screen.findByRole("dialog", { name: "Du har ikke tilgang til saksdetaljer" }),
      ).toBeDefined();
      expect(screen.getByText(/lesetilgang for Watson-Holmes/)).toBeDefined();
      expect(detaljLoader).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("button", { name: "OK" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(router.state.location.pathname + router.state.location.search).toBe(
        "/alle-saker?side=3&steg=OPPRETTET",
      );
      expect(screen.queryByRole("heading", { name: "Saksdetaljer" })).toBeNull();
      fireEvent.click(screen.getByRole("link", { name: "201" }));
      expect(await screen.findByRole("dialog")).toBeDefined();
    },
  );

  it("lar Holmes navigere til andre oversikter", async () => {
    const { router } = renderSperre();
    fireEvent.click(screen.getByRole("link", { name: "Statistikk" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/statistikk"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("lar ordinære brukere åpne saksdetaljer", async () => {
    const { detaljLoader } = renderSperre(false);
    fireEvent.click(screen.getByRole("link", { name: "201" }));
    expect(await screen.findByRole("heading", { name: "Saksdetaljer" })).toBeDefined();
    expect(detaljLoader).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("overstyrer ikke ordinære brukeres sperre for ulagrede endringer", async () => {
    const { detaljLoader } = renderSperre(false, true);
    fireEvent.click(screen.getByRole("link", { name: "Åpne en annen sak" }));

    expect(await screen.findByText("Bekreft ulagrede endringer")).toBeDefined();
    expect(detaljLoader).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
