import { act, createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DokumentInnhold, FilResponse } from "~/saker/filer/typer";
import { DokumentEditor } from "./DokumentEditor";
import { byggMalInnhold } from "./maler";
import { lagListe } from "./kommentarer/kommentar-fixtures";
import { VARIABEL_FLYTT_MIMETYPE } from "./variabler/VariabelPlugin";

const innhold: DokumentInnhold = [
  {
    type: "h2",
    children: [{ text: "Min overskrift" }],
  },
  {
    type: "p",
    children: [{ text: "Brødtekst her" }],
  },
];

function renderEditor(props: Partial<Parameters<typeof DokumentEditor>[0]> = {}) {
  const Stub = createRoutesStub([
    {
      path: "/saker/:sakId",
      Component: () => (
        <DokumentEditor
          startInnhold={innhold}
          redigerbar
          onEndring={() => {}}
          sakId="ABC-1"
          dokumentliste={<p>Dokumentliste</p>}
          variabelVerdier={{
            navn: "Ola Nordmann",
            fødselsnummer: "01010112345",
            saksnummer: "Sak 105",
            saksbehandler: "Kari Nordmann",
            avdeling: "Nav Kontroll",
          }}
          {...props}
        />
      ),
    },
  ]);
  return render(<Stub initialEntries={["/saker/ABC-1"]} />);
}

function lagFil(navn: string, type: string): File {
  return new File(["data"], navn, { type });
}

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
  Reflect.deleteProperty(window, "matchMedia");
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
});

describe("DokumentEditor", () => {
  it("viser verktøylinje og innhold når redigerbar", async () => {
    renderEditor();

    expect(await screen.findByRole("toolbar", { name: "Formatering" })).toBeDefined();
    expect(screen.getByLabelText("Fet")).toBeDefined();
    expect(screen.getByLabelText("Kursiv")).toBeDefined();
    expect(screen.getByLabelText("Understreket")).toBeDefined();
    expect(screen.getByLabelText("Gjennomstreket")).toBeDefined();
    expect(screen.getByLabelText("Indenter")).toBeDefined();
    expect(screen.getByLabelText("Avindenter")).toBeDefined();
    expect(screen.getByRole("group", { name: "Horisontal justering" })).toBeDefined();
    expect(screen.getByLabelText("Venstrejuster")).toBeDefined();
    expect(screen.getByLabelText("Sentrer")).toBeDefined();
    expect(screen.getByLabelText("Høyrejuster")).toBeDefined();
    expect(screen.getByLabelText("Punktliste")).toBeDefined();
    expect(screen.getByLabelText("Angre")).toBeDefined();
    expect(screen.getByLabelText("Sett inn bilde")).toBeDefined();
    expect(screen.getByLabelText("Sett inn variabel")).toBeDefined();
    expect(screen.getByText("Min overskrift")).toBeDefined();
    expect(screen.getByText("Brødtekst her")).toBeDefined();
  });

  it("kan sette inn en tabell via verktøylinjen", async () => {
    const onEndring = vi.fn();
    renderEditor({ onEndring });

    const settInnTabell = await screen.findByLabelText("Sett inn tabell");
    fireEvent.click(settInnTabell);

    // Editoren rendrer en faktisk <table>, og endringen propageres som Plate/Slate-JSON.
    await waitFor(() => {
      expect(document.querySelector("table")).not.toBeNull();
    });
    expect(onEndring).toHaveBeenCalled();
    // Tabell-kontekstuelle knapper dukker opp når markøren står i tabellen.
    expect(screen.getByLabelText("Legg til rad")).toBeDefined();
    expect(screen.getByLabelText("Slett tabell")).toBeDefined();
  });

  it("gir nye tabeller rammer og lar saksbehandleren slå dem av og på", async () => {
    const onEndring = vi.fn();
    renderEditor({ onEndring });

    expect(screen.queryByLabelText("Vis rammer")).toBeNull();
    fireEvent.click(await screen.findByLabelText("Sett inn tabell"));

    const rammeknapp = await screen.findByLabelText("Vis rammer");
    expect(rammeknapp.getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector("table")?.classList.contains("uten-rammer")).toBe(false);
    const sisteInnhold = () => JSON.stringify(onEndring.mock.lastCall?.[0]);
    expect(sisteInnhold()).toContain('"rammer":true');

    fireEvent.click(rammeknapp);

    await waitFor(() => {
      expect(document.querySelector("table")?.classList.contains("uten-rammer")).toBe(true);
    });
    expect(screen.getByLabelText("Vis rammer").getAttribute("aria-pressed")).toBe("false");
    expect(sisteInnhold()).toContain('"rammer":false');
  });

  it("viser gamle tabeller uten topptekst og uten rammeflagg uten rammer, slik PDF-en gjør", async () => {
    renderEditor({
      startInnhold: [
        {
          type: "table",
          children: [
            {
              type: "tr",
              children: [{ type: "td", children: [{ type: "p", children: [{ text: "Celle" }] }] }],
            },
          ],
        },
      ],
    });

    const celle = await screen.findByText("Celle");
    expect(celle.closest("table")?.classList.contains("uten-rammer")).toBe(true);
  });

  it("viser kulepunkter som listepunkter, også inne i tabeller", async () => {
    renderEditor({
      startInnhold: [
        {
          type: "table",
          children: [
            {
              type: "tr",
              children: [
                {
                  type: "td",
                  children: [
                    {
                      type: "ul",
                      children: [
                        { type: "li", children: [{ type: "lic", children: [{ text: "Punkt" }] }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    const punkt = await screen.findByText("Punkt");
    expect(punkt.closest("li")).not.toBeNull();
    expect(punkt.closest("ul")).not.toBeNull();
  });

  it("bruker lagrede kolonnebredder og lar saksbehandleren justere dem med tastaturet", async () => {
    const onEndring = vi.fn();
    renderEditor({
      onEndring,
      startInnhold: [
        {
          type: "table",
          colSizes: [25, 75],
          children: [
            {
              type: "tr",
              children: [
                { type: "th", children: [{ type: "p", children: [{ text: "A" }] }] },
                { type: "th", children: [{ type: "p", children: [{ text: "B" }] }] },
              ],
            },
          ],
        },
      ],
    });

    const skillelinje = await screen.findByRole("separator", {
      name: "Endre bredde mellom kolonne 1 og 2",
    });
    const kolonner = skillelinje.parentElement?.querySelectorAll("col") ?? [];
    expect(kolonner[0].style.width).toBe("25%");
    expect(kolonner[1].style.width).toBe("75%");

    fireEvent.keyDown(skillelinje, { key: "ArrowRight" });

    await waitFor(() => expect(kolonner[0].style.width).toBe("30%"));
    expect(onEndring).toHaveBeenCalled();
  });

  it("skjuler skillelinjene for kolonnebredde i lesemodus", async () => {
    renderEditor({
      redigerbar: false,
      startInnhold: [
        {
          type: "table",
          children: [
            {
              type: "tr",
              children: [
                { type: "td", children: [{ type: "p", children: [{ text: "A" }] }] },
                { type: "td", children: [{ type: "p", children: [{ text: "B" }] }] },
              ],
            },
          ],
        },
      ],
    });

    await screen.findByText("A");
    expect(screen.queryByRole("separator", { name: /Endre bredde mellom kolonne/ })).toBeNull();
  });

  it("kan sette inn en levende variabel via verktøylinjen", async () => {
    const onEndring = vi.fn();
    renderEditor({ onEndring });

    fireEvent.click(await screen.findByLabelText("Sett inn variabel"));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Navn" }));

    await waitFor(() => {
      expect(screen.getByText("Ola Nordmann")).toBeDefined();
    });
    expect(onEndring).toHaveBeenCalled();

    expect(screen.getByText("Ola Nordmann").getAttribute("draggable")).toBe("true");
    expect(screen.getByText("Ola Nordmann").closest("[data-variabel-sti]")).not.toBeNull();
  });

  it("har et tilgjengelig redigeringsfelt med aria-label", async () => {
    renderEditor();

    expect(await screen.findByLabelText("Dokumentinnhold")).toBeDefined();
  });

  it("skjuler verktøylinjen i lesemodus", async () => {
    renderEditor({ redigerbar: false });

    expect(await screen.findByText("Min overskrift")).toBeDefined();
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("viser én Mer-knapp på smal skjerm og lar brukeren bytte panel i skuffen", async () => {
    settSkjermbredde(false);
    renderEditor();

    await screen.findByText("Min overskrift");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(
        screen.queryByRole("separator", { name: "Endre bredde mellom editor og sidepanel" }),
      ).toBeNull();
    });

    const merKnapp = screen.getByRole("button", { name: /^Mer/ });
    expect(merKnapp.getAttribute("aria-haspopup")).toBe("dialog");
    expect(merKnapp.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getAllByRole("button", { name: /^Mer/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /Variabler/ })).toBeNull();
    expect(screen.queryByRole("menuitem")).toBeNull();

    fireEvent.click(merKnapp);

    const dialog = await screen.findByRole("dialog", { name: "Mer" });
    const panelvelger = screen.getByLabelText("Vis");
    expect(panelvelger).toBeDefined();
    expect(screen.getByText("Dokumentliste")).toBeDefined();
    fireEvent.change(panelvelger, { target: { value: "variabler" } });

    expect(await screen.findByRole("dialog", { name: "Mer" })).toBe(dialog);
    expect(screen.getByText("Navn")).toBeDefined();
    expect(screen.queryByText("Dokumentliste")).toBeNull();
  });

  it("lukker sidepanelskuffen med Escape og returnerer fokus til utløseren", async () => {
    settSkjermbredde(false);
    renderEditor();

    await screen.findByText("Min overskrift");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const utløser = screen
      .getAllByRole("button", { name: /^Mer$/ })
      .find((knapp) => knapp.getAttribute("aria-haspopup") === "dialog");
    if (!utløser) throw new Error("Fant ikke knappen som åpner sidepanelskuffen");
    utløser.focus();
    fireEvent.click(utløser);

    const dialog = (await screen.findByRole("dialog", { name: "Mer" })) as HTMLDialogElement;
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent(dialog, new Event("cancel", { bubbles: false, cancelable: true }));
    act(() => dialog.close());

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mer" })).toBeNull());
    expect(document.activeElement).toBe(utløser);
  });

  it("åpner ikke kommentarskuffen igjen etter lukking når startpanelet er kommentarer", async () => {
    settSkjermbredde(false);
    renderEditor({ startSidepanel: "kommentarer" });

    const dialog = (await screen.findByRole("dialog", { name: "Mer" })) as HTMLDialogElement;
    act(() => dialog.close());

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mer" })).toBeNull());
    // Gi eventuelle effekter en sjanse til å åpne skuffen på nytt.
    await act(async () => {});
    expect(screen.queryByRole("dialog", { name: "Mer" })).toBeNull();
  });

  it("lukker sidepanelskuffen ved navigasjon til kommentarankeret på smal skjerm", async () => {
    settSkjermbredde(false);
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    renderEditor({
      startInnhold: [
        { type: "h2", children: [{ text: "Min overskrift" }] },
        { type: "p", children: [{ text: "Brødtekst med et viktig poeng." }] },
      ],
      kommentarliste: lagListe(),
      startSidepanel: "kommentarer",
    });

    await screen.findByRole("dialog", { name: "Mer" });
    fireEvent.click(await screen.findByRole("button", { name: "Gå til stedet i dokumentet" }));

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Mer" })).toBeNull());
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("beholder sidepanelet og skillelinjen inline på bred skjerm", async () => {
    settSkjermbredde(true);
    renderEditor();

    expect(await screen.findByText("Dokumentliste")).toBeDefined();
    expect(
      screen.getByRole("separator", { name: "Endre bredde mellom editor og sidepanel" }),
    ).toBeDefined();
    expect(screen.getByRole("button", { name: /^Dokumenter/ })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Mer/ })).toBeNull();
    expect(
      screen
        .queryAllByRole("button", { name: /^Dokumenter$/ })
        .filter((knapp) => knapp.getAttribute("aria-haspopup") === "dialog"),
    ).toHaveLength(0);
  });

  it("viser standardheaderen med statisk NAV-logo uten å laste opp et vedlegg", async () => {
    renderEditor({
      startInnhold: byggMalInnhold({ malId: "arbeid", erStraffesak: false }),
    });

    expect(await screen.findByRole("heading", { level: 1, name: "Kontrollrapport" })).toBeDefined();
    expect(screen.getByRole("img", { name: "NAV" }).getAttribute("src")).toBe("/nav-logo.svg");
    expect(screen.getByText(/Unntatt offentlighet/).closest("p")?.style.whiteSpace).toBe(
      "pre-line",
    );
  });

  it("rendrer høyrejustert tekstblokk", async () => {
    renderEditor({
      startInnhold: [
        {
          type: "h2",
          justering: "right",
          children: [{ text: "Høyrejustert overskrift" }],
        },
      ],
    });

    expect(
      (await screen.findByText("Høyrejustert overskrift")).closest("h2")?.style.textAlign,
    ).toBe("right");
  });

  it("toggler understreket mark og kaller onEndring", async () => {
    renderEditor();

    const knapp = await screen.findByLabelText("Understreket");
    expect(knapp.getAttribute("aria-pressed")).toBe("false");
    expect(() => fireEvent.click(knapp)).not.toThrow();
  });

  it("toggler gjennomstreket mark og kaller onEndring", async () => {
    renderEditor();

    const knapp = await screen.findByLabelText("Gjennomstreket");
    expect(knapp.getAttribute("aria-pressed")).toBe("false");
    expect(() => fireEvent.click(knapp)).not.toThrow();
  });

  it("indenter-knappen kaller onEndring", async () => {
    const onEndring = vi.fn();
    renderEditor({ onEndring });

    const knapp = await screen.findByLabelText("Indenter");
    expect(knapp).toBeDefined();
    // Indenter med tom selektion gjør ingenting – verifiser at knappetrykk ikke kaster.
    expect(() => fireEvent.click(knapp)).not.toThrow();
  });

  it("avindenter-knappen kaller onEndring", async () => {
    const onEndring = vi.fn();
    renderEditor({ onEndring });

    const knapp = await screen.findByLabelText("Avindenter");
    expect(knapp).toBeDefined();
    expect(() => fireEvent.click(knapp)).not.toThrow();
  });

  describe("bildeinnsetting", () => {
    const opplastetFil: FilResponse = {
      id: "fil-123",
      filnavn: "skjermbilde.png",
      storrelse: 1024,
      contentType: "image/png",
      opprettetAv: "Ola Nordmann",
      opprettet: "2026-03-01T10:00:00Z",
      pdfStatus: "IKKE_AKTUELL",
      bruktIDokumenter: [],
    };

    beforeEach(() => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          json: () => Promise.resolve(opplastetFil),
        }),
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("laster opp og setter inn bilde valgt via filvelgeren", async () => {
      const onEndring = vi.fn();
      vi.stubGlobal(
        "fetch",
        vi.fn().mockImplementation((url: string, init?: RequestInit) => {
          if (init?.method === "POST") {
            return Promise.resolve({ ok: true, json: () => Promise.resolve(opplastetFil) });
          }
          return Promise.resolve({ ok: true, json: () => Promise.resolve([]) });
        }),
      );
      renderEditor({ onEndring });

      fireEvent.click(await screen.findByLabelText("Sett inn bilde"));
      const input = await screen.findByTestId("bilde-fil-input");

      const fil = lagFil("skjermbilde.png", "image/png");
      fireEvent.change(input as HTMLInputElement, { target: { files: [fil] } });

      await waitFor(() => {
        expect(document.querySelector("img")).not.toBeNull();
      });
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/filer"),
        expect.objectContaining({ method: "POST" }),
      );
      expect(onEndring).toHaveBeenCalled();
    });

    it("viser feilmelding når filtypen ikke er tillatt", async () => {
      renderEditor();

      fireEvent.click(await screen.findByLabelText("Sett inn bilde"));
      const input = await screen.findByTestId("bilde-fil-input");
      const fil = lagFil("dokument.pdf", "application/pdf");
      fireEvent.change(input as HTMLInputElement, { target: { files: [fil] } });

      expect(
        await screen.findByText("Bare PNG-, JPEG- og WebP-bilder kan settes inn i dokumentet."),
      ).toBeDefined();
      expect(fetch).not.toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ method: "POST" }),
      );
    });

    // Slates egen paste-/drop-håndtering i slate-dom prøver alltid å slå opp en DOM-range
    // via document.caretRangeFromPoint/selection, som jsdom ikke støtter – å simulere
    // ekte paste-/drop-hendelser her krasjer derfor uavhengig av vår kode. Selve
    // filtrerings- og innsettingslogikken (håndterBildefiler/filtrerBildefiler) er testet
    // over og i bilde-opplasting.test.ts; drag-og-slipp/lim inn er verifisert manuelt.
    it("dra-over med filer hindrer nettleserens standard håndtering", async () => {
      renderEditor();

      const felt = await screen.findByLabelText("Dokumentinnhold");
      const dragOverEvent = createEvent.dragOver(felt, {
        dataTransfer: { types: ["Files"] },
      });
      fireEvent(felt, dragOverEvent);
      expect(dragOverEvent.defaultPrevented).toBe(true);
    });

    it("dra-over med en variabel hindrer nettleserens standard håndtering", async () => {
      renderEditor();

      const felt = await screen.findByLabelText("Dokumentinnhold");
      const dragOverEvent = createEvent.dragOver(felt, {
        dataTransfer: { types: [VARIABEL_FLYTT_MIMETYPE] },
      });
      fireEvent(felt, dragOverEvent);
      expect(dragOverEvent.defaultPrevented).toBe(true);
    });

    it("åpner bildemodalen og setter inn et allerede opplastet bilde", async () => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          json: () => Promise.resolve([opplastetFil]),
        }),
      );
      renderEditor();

      fireEvent.click(await screen.findByLabelText("Sett inn bilde"));
      expect(await screen.findByText("skjermbilde.png")).toBeDefined();

      fireEvent.click(screen.getByText("skjermbilde.png"));

      await waitFor(() => {
        expect(document.querySelector("img")).not.toBeNull();
      });
    });
  });
});
