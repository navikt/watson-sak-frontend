import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createRoutesStub, useSearchParams } from "react-router";
import { formaterFødselsnummer } from "~/utils/string-utils";
import { MigreringInnhold } from "./MigreringInnhold";
import type {
  MigreringMottakere,
  MigreringAnsatt,
  MigreringKandidat,
  MigreringLister,
  MigreringSide,
  Migreringsstatus,
} from "./types";

const basis: MigreringKandidat = {
  kandidatId: "UTREDNING:100245",
  kilde: "UTREDNING",
  legacyKilde: "UTREDNING",
  pid: "100245",
  legacyPid: "100245",
  kategori: "TIPS_RESTANSE",
  navn: "Eksempel",
  ansvar: { type: "BEKREFTET", navIdent: "L999999" },
  enhet: "4812",
  vurdering: "MULIG_KANDIDAT",
  ekskluderFraStatistikk: false,
  referansedato: "2023-01-01",
  referansedatoFelt: "TIPSINNDATO",
  fase: "Utredning",
  begrunnelse: "Eksempel",
  kildefelter: [],
  personIdent: "11223344556",
  migreringsstatus: "IKKE_PABEGYNT",
};

function kandidat(
  pid: string,
  status: Migreringsstatus,
  sakId: number | null = null,
  ekstra: Partial<MigreringKandidat> = {},
): MigreringKandidat {
  return {
    ...basis,
    kandidatId: `UTREDNING:${pid}`,
    pid,
    legacyPid: pid,
    migreringsstatus: status,
    alleredeMigrertTilKontrollsakId: sakId,
    ...ekstra,
  };
}

function lagSide(
  kandidater: MigreringKandidat[],
  side = 1,
  totalSider = kandidater.length > 0 ? 1 : 0,
  totalAntall = kandidater.length,
): MigreringSide {
  return { kandidater, side, totalSider, totalAntall };
}

const ansatteValg: MigreringAnsatt[] = [
  {
    navIdent: "Z999001",
    navn: "Åse Hansen",
    enhetId: "4812",
    enhetNavn: "Avdeling Nord",
  },
  {
    navIdent: "Z999002",
    navn: "Bjørn Berg",
    enhetId: "4813",
    enhetNavn: "Avdeling Sør",
  },
];

const mottakerValg: MigreringMottakere = {
  enheter: [
    { id: "nord", navn: "Nord" },
    { id: "ost", navn: "Øst" },
  ],
  mottakere: [
    { navIdent: "Z999001", navn: "Åse Hansen", enhetId: "ost", enhetNavn: "Øst" },
    { navIdent: "Z999002", navn: "Bjørn Berg", enhetId: "ost", enhetNavn: "Øst" },
    { navIdent: "Z999010", navn: "Nora Nordli", enhetId: "nord", enhetNavn: "Nord" },
  ],
};

function lagLister(delvis: Partial<MigreringLister> = {}): MigreringLister {
  return {
    liste: lagSide([]),
    skalIkkeFlyttes: lagSide([]),
    ansatteValg: [],
    mottakerValg: { enheter: [], mottakere: [] },
    filter: { status: [], enhet: null, ansvarlig: null },
    erLeder: false,
    utilgjengelig: false,
    ...delvis,
  };
}

async function velgIMeny(pid: string, valg: string) {
  fireEvent.click(screen.getByRole("button", { name: `Handlinger for PID ${pid}` }));
  fireEvent.click(await screen.findByRole("menuitem", { name: valg }));
}

function nærmeste(element: HTMLElement, selektor: string): HTMLElement {
  const treff = element.closest<HTMLElement>(selektor);
  if (!treff) throw new Error(`Fant ikke ${selektor}`);
  return treff;
}

function SokParametere() {
  const [params] = useSearchParams();
  return <output data-testid="sok">{params.toString()}</output>;
}

function renderSide(
  lister: MigreringLister,
  url = "/migrering",
  tildelingsSvar: unknown = { ok: true },
) {
  const tildel = vi.fn(async () => tildelingsSvar);
  const forhåndsutfyll = vi.fn(() => null);
  const Stub = createRoutesStub([
    {
      path: "/migrering",
      Component: () => (
        <>
          <MigreringInnhold lister={lister} />
          <SokParametere />
        </>
      ),
      action: tildel,
    },
    { path: "/api/registrer-sak/forhåndsutfyll", action: forhåndsutfyll },
    { path: "/saker/:sakId", Component: () => <div>Saksdetaljer</div> },
  ]);
  return { ...render(<Stub initialEntries={[url]} />), tildel, forhåndsutfyll };
}

beforeAll(() => {
  // jsdom mangler støtte for modale dialoger.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
});

describe("MigreringInnhold", () => {
  it("viser overskrift, infotekst og tabell med PID, Fødsels- eller d-nummer, Opprettet i Access og Status", () => {
    renderSide(lagLister({ liste: lagSide([kandidat("100245", "IKKE_PABEGYNT")]) }));

    expect(screen.getByRole("heading", { level: 1, name: "Flytt fra Access" })).not.toBeNull();
    expect(screen.getByText("Her ser du dine egne saker.", { exact: false })).not.toBeNull();
    for (const navn of ["PID", "Fødsels- eller d-nummer", "Opprettet i Access", "Status"]) {
      expect(screen.getByRole("columnheader", { name: navn })).not.toBeNull();
    }
    expect(screen.getByText("112233 44556")).not.toBeNull();
  });

  it("starter flyttingen med fnr og migreringsnøkkel når saken ikke er påbegynt", () => {
    const { container } = renderSide(
      lagLister({ liste: lagSide([kandidat("100245", "IKKE_PABEGYNT")]) }),
    );

    const knapp = screen.getByRole("button", {
      name: "Flytt sak med PID 100245 fra Access",
    });
    expect((knapp as HTMLButtonElement).disabled).toBe(false);
    const form = knapp.closest("form");
    expect(form?.querySelector('input[name="legacyPid"]')).not.toBeNull();
    expect(form?.querySelector('input[name="legacyKilde"]')).not.toBeNull();
    expect(form?.querySelector('input[name="fnr"]')).not.toBeNull();
    expect(container.querySelectorAll("form")).toHaveLength(1);
    expect(within(nærmeste(knapp, "tr")).getByText("Ikke startet")).not.toBeNull();
  });

  it("lenker PID til saken og viser status når flyttingen er påbegynt eller ferdig", () => {
    renderSide(
      lagLister({
        liste: lagSide([
          kandidat("100245", "FULLSTENDIG", 1181),
          kandidat("100246", "UNDER_MIGRERING", 1182),
        ]),
      }),
    );

    const ferdig = screen.getByRole("link", { name: "100245" });
    expect(ferdig.getAttribute("href")).toBe("/saker/1181");
    expect(within(nærmeste(ferdig, "tr")).getByText("Ferdig flyttet")).not.toBeNull();

    const påbegynt = screen.getByRole("link", { name: "100246" });
    expect(påbegynt.getAttribute("href")).toBe("/saker/1182");
    expect(within(nærmeste(påbegynt, "tr")).getByText("Under flytting")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Flytt sak med PID/ })).toBeNull();
  });

  it("åpner saken når man klikker et annet sted i raden", async () => {
    renderSide(lagLister({ liste: lagSide([kandidat("100245", "FULLSTENDIG", 1181)]) }));

    fireEvent.click(screen.getByText("01.01.2023"));

    expect(await screen.findByText("Saksdetaljer")).not.toBeNull();
  });

  it("viser bare PID, ikke flytteknapp, når ansvaret ikke er bekreftet", () => {
    renderSide(
      lagLister({
        liste: lagSide([
          kandidat("100245", "IKKE_PABEGYNT", null, {
            ansvar: { type: "UKJENT" },
          }),
        ]),
      }),
    );

    expect(
      screen.queryByRole("button", {
        name: "Flytt sak med PID 100245 fra Access",
      }),
    ).toBeNull();
    expect(screen.getByText("100245")).not.toBeNull();
    expect(screen.getByText("–", { selector: "td" })).not.toBeNull();
  });

  it("skjuler statusendring inntil autorisasjon og faglige overganger er implementert", () => {
    // TODO SAK-67, rød sone: test autorisert manuell overgang når backend er klar.
    renderSide(
      lagLister({
        liste: lagSide([kandidat("100245", "UNDER_MIGRERING", 1182)]),
      }),
    );
    expect(screen.queryByRole("button", { name: "Merk migrering fullstendig" })).toBeNull();
  });

  it("viser feilmelding når backend var utilgjengelig", () => {
    renderSide(lagLister({ utilgjengelig: true }));

    expect(screen.getByText(/Vi fikk ikke hentet hele listen/)).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Flytt sak med PID/ })).toBeNull();
  });

  it("viser tom-tekst uten saker", () => {
    renderSide(lagLister());
    expect(screen.getByText("Ingen saker å vise.")).not.toBeNull();
  });

  describe("filter", () => {
    it("viser statusfilter med valgt status, men ikke avdeling og saksbehandler for saksbehandlere", () => {
      renderSide(
        lagLister({
          filter: { status: ["UNDER_MIGRERING"], enhet: null, ansvarlig: null },
        }),
      );

      const gruppe = screen.getByRole("group", { name: "Status" });
      expect(within(gruppe).getByText("Ikke startet")).not.toBeNull();
      expect(within(gruppe).getByText("Under flytting")).not.toBeNull();
      expect(within(gruppe).getByText("Ferdig flyttet")).not.toBeNull();
      expect(screen.queryByLabelText("Avdeling")).toBeNull();
      expect(screen.queryByLabelText("Saksbehandler")).toBeNull();
    });

    it("legger til og fjerner status i URL-en og starter på side 1", () => {
      renderSide(lagLister(), "/migrering?side=2");
      const gruppe = screen.getByRole("group", { name: "Status" });

      fireEvent.click(within(gruppe).getByText("Under flytting"));
      expect(screen.getByTestId("sok").textContent).toBe("status=UNDER_MIGRERING");
    });

    it("fjerner en valgt status når den klikkes igjen", () => {
      renderSide(
        lagLister({
          filter: { status: ["UNDER_MIGRERING"], enhet: null, ansvarlig: null },
        }),
        "/migrering?status=UNDER_MIGRERING",
      );

      fireEvent.click(
        within(screen.getByRole("group", { name: "Status" })).getByText("Under flytting"),
      );
      expect(screen.getByTestId("sok").textContent).toBe("");
    });

    it("gir ledere valg for avdeling og saksbehandler som oppdaterer URL-en", () => {
      renderSide(lagLister({ erLeder: true, ansatteValg }), "/migrering?side=2");

      fireEvent.change(screen.getByLabelText("Avdeling"), {
        target: { value: "4812" },
      });
      expect(screen.getByTestId("sok").textContent).toBe("enhet=4812");

      fireEvent.change(screen.getByLabelText("Saksbehandler"), {
        target: { value: "Z999001" },
      });
      expect(screen.getByTestId("sok").textContent).toBe("enhet=4812&ansvarlig=Z999001");

      fireEvent.change(screen.getByLabelText("Saksbehandler"), {
        target: { value: "" },
      });
      expect(screen.getByTestId("sok").textContent).toBe("enhet=4812");
    });

    it("skiller lederens egne saker fra andres med overskrifter", () => {
      const egen = (pid: string) =>
        kandidat(pid, "IKKE_PABEGYNT", null, {
          ansvar: { type: "BEKREFTET", navIdent: "L1" },
        });
      const andres = (pid: string) =>
        kandidat(pid, "IKKE_PABEGYNT", null, {
          ansvar: { type: "BEKREFTET", navIdent: "Z999001" },
        });
      renderSide(
        lagLister({
          erLeder: true,
          ansatteValg,
          egenNavIdent: "L1",
          liste: lagSide([egen("1"), egen("2"), andres("3"), andres("4")]),
        }),
      );

      expect(screen.getAllByRole("rowheader").map((e) => e.textContent)).toEqual([
        "Dine saker",
        "Andre saker",
      ]);

      // thead er første radgruppe. Hver tbody har bare sin egen overskrift og sine egne kandidater.
      const [, dine, andre] = screen.getAllByRole("rowgroup");
      expect(
        within(dine)
          .getAllByRole("rowheader")
          .map((e) => e.textContent),
      ).toEqual(["Dine saker"]);
      expect(within(dine).queryByText("3")).toBeNull();
      expect(within(dine).getByText("1")).toBeTruthy();
      expect(within(dine).getByText("2")).toBeTruthy();
      expect(
        within(andre)
          .getAllByRole("rowheader")
          .map((e) => e.textContent),
      ).toEqual(["Andre saker"]);
      expect(within(andre).getByText("3")).toBeTruthy();
      expect(within(andre).queryByText("1")).toBeNull();
    });

    it("viser bare «Andre saker» når siden bare har andres saker", () => {
      const andres = (pid: string) =>
        kandidat(pid, "IKKE_PABEGYNT", null, {
          ansvar: { type: "BEKREFTET", navIdent: "Z999001" },
        });
      renderSide(
        lagLister({
          erLeder: true,
          ansatteValg,
          egenNavIdent: "L1",
          liste: lagSide([andres("3"), andres("4")]),
        }),
      );

      expect(screen.getAllByRole("rowheader").map((e) => e.textContent)).toEqual(["Andre saker"]);
    });

    it("viser ingen overskrifter for andre enn ledere", () => {
      renderSide(lagLister({ liste: lagSide([kandidat("1", "IKKE_PABEGYNT")]) }));

      expect(screen.queryAllByRole("rowheader")).toEqual([]);
    });

    it("begrenser saksbehandlerlisten til valgt avdeling", () => {
      renderSide(
        lagLister({
          erLeder: true,
          ansatteValg,
          filter: { status: [], enhet: "4813", ansvarlig: null },
        }),
      );

      const valg = within(screen.getByLabelText("Saksbehandler")).getAllByRole("option");
      expect(valg.map((o) => o.textContent)).toEqual(["Alle", "Bjørn Berg"]);
    });
  });

  describe("leder", () => {
    const ansattSak = kandidat("200001", "IKKE_PABEGYNT", null, {
      ansvar: { type: "BEKREFTET", navIdent: "Z999001" },
      ansvarligNavn: "Åse Hansen",
      personIdent: "22334455667",
    });
    const ansattUnderFlytting = kandidat("200002", "UNDER_MIGRERING", 1190, {
      ansvar: { type: "BEKREFTET", navIdent: "Z999001" },
      ansvarligNavn: "Åse Hansen",
      personIdent: null,
    });

    function renderLeder(tildelingsSvar?: unknown, mottaker: MigreringMottakere = mottakerValg) {
      return renderSide(
        lagLister({
          erLeder: true,
          egenNavIdent: "L999999",
          ansatteValg,
          mottakerValg: mottaker,
          liste: lagSide([ansattSak, ansattUnderFlytting, kandidat("100245", "IKKE_PABEGYNT")]),
        }),
        "/migrering",
        tildelingsSvar,
      );
    }

    const ansatteTabell = () => within(screen.getByRole("table"));

    it("viser fødselsnummer på ansattes saker", () => {
      renderLeder();

      expect(ansatteTabell().getByText(formaterFødselsnummer("22334455667"))).not.toBeNull();
    });

    it("viser én liste med saksbehandler, og ingen flytteknapp på andres saker", () => {
      renderLeder();

      const ansatte = ansatteTabell();
      expect(ansatte.getByRole("columnheader", { name: "Saksbehandler" })).not.toBeNull();
      expect(ansatte.getAllByText("Åse Hansen")).toHaveLength(2);
      expect(
        ansatte.queryByRole("button", {
          name: "Flytt sak med PID 200001 fra Access",
        }),
      ).toBeNull();
      expect(
        ansatte.getByRole("button", {
          name: "Flytt sak med PID 100245 fra Access",
        }),
      ).not.toBeNull();
    });

    it("samler handlingene i en meny, bare for saker som ikke er påbegynt", async () => {
      renderLeder();

      const ansatte = ansatteTabell();
      expect(ansatte.queryByRole("button", { name: "Handlinger for PID 200002" })).toBeNull();
      expect(ansatte.queryByRole("button", { name: /Marker PID/ })).toBeNull();

      fireEvent.click(ansatte.getByRole("button", { name: "Handlinger for PID 200001" }));
      const valg = (await screen.findAllByRole("menuitem")).map((v) => v.textContent);
      expect(valg).toEqual(["Allerede flyttet", "Skal ikke flyttes", "Endre tildeling"]);
    });

    it("starter ikke flyttingen når lederen velger i menyen på en egen sak", async () => {
      const { forhåndsutfyll } = renderLeder();

      await velgIMeny("100245", "Skal ikke flyttes");

      expect(await screen.findByRole("radio", { name: "Duplikat" })).not.toBeNull();
      await new Promise((r) => setTimeout(r, 0));
      expect(forhåndsutfyll).not.toHaveBeenCalled();
    });

    it("menyknappen heter Handlinger og har en pil som snur når menyen åpnes", () => {
      renderLeder();

      const knapp = screen.getByRole("button", { name: "Handlinger for PID 100245" });
      expect(knapp.textContent).toBe("Handlinger");
      expect(knapp.getAttribute("aria-expanded")).toBe("false");
      const pilNed = knapp.querySelector("svg")?.innerHTML;

      fireEvent.click(knapp);

      expect(knapp.getAttribute("aria-expanded")).toBe("true");
      expect(knapp.querySelector("svg")?.innerHTML).not.toBe(pilNed);
    });

    it("åpner «Skal ikke flyttes» fra menyen", async () => {
      renderLeder();

      await velgIMeny("200001", "Skal ikke flyttes");

      expect(await screen.findByRole("radio", { name: "Duplikat" })).not.toBeNull();
    });

    async function velgMottaker(dialog: HTMLElement, enhetId: string, søk: string, valg: string) {
      fireEvent.change(within(dialog).getByRole("combobox", { name: "Enhet" }), {
        target: { value: enhetId },
      });
      await act(async () => {
        fireEvent.change(within(dialog).getByRole("combobox", { name: "Ny saksbehandler" }), {
          target: { value: søk },
        });
      });
      await act(async () => {
        fireEvent.pointerUp(within(dialog).getByRole("option", { name: valg }));
      });
    }

    it("lar lederen velge enhet og søke etter saksbehandler i den enheten, og sender valget", async () => {
      const { tildel } = renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      expect(
        within(dialog).getByRole("combobox", { name: "Enhet" }).querySelectorAll("option").length,
      ).toBe(3);
      expect(within(dialog).getByRole("button", { name: "Lagre" }).hasAttribute("disabled")).toBe(
        true,
      );

      await velgMottaker(dialog, "ost", "Bjørn", "Bjørn Berg (Z999002)");
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(tildel).toHaveBeenCalledTimes(1));
      const kall = (tildel.mock.calls[0] as unknown as [{ request: Request }])[0];
      const skjema = await kall.request.formData();
      expect(skjema.get("kandidatId")).toBe("UTREDNING:200001");
      expect(skjema.get("navIdent")).toBe("Z999002");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("lar lederen flytte saken til saksbehandler i en annen enhet", async () => {
      const { tildel } = renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      await velgMottaker(dialog, "nord", "Nora", "Nora Nordli (Z999010)");
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(tildel).toHaveBeenCalledTimes(1));
      const kall = (tildel.mock.calls[0] as unknown as [{ request: Request }])[0];
      expect((await kall.request.formData()).get("navIdent")).toBe("Z999010");
    });

    it("forhåndsvelger lederens egen enhet", async () => {
      renderLeder(undefined, {
        enheter: mottakerValg.enheter,
        mottakere: [
          ...mottakerValg.mottakere,
          { navIdent: "L999999", navn: "Leder Lederesen", enhetId: "nord", enhetNavn: "Nord" },
        ],
      });

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");

      expect(
        (within(dialog).getByRole("combobox", { name: "Enhet" }) as HTMLSelectElement).value,
      ).toBe("nord");
    });

    it("lar enheten stå uvalgt når lederens enhet ikke finnes i listen", async () => {
      renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");

      expect(
        (within(dialog).getByRole("combobox", { name: "Enhet" }) as HTMLSelectElement).value,
      ).toBe("");
    });

    it("viser bare saksbehandlere i valgt enhet, og ikke dagens ansvarlig", async () => {
      renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      fireEvent.change(within(dialog).getByRole("combobox", { name: "Enhet" }), {
        target: { value: "ost" },
      });
      await act(async () => {
        fireEvent.click(within(dialog).getByRole("combobox", { name: "Ny saksbehandler" }));
      });

      expect(within(dialog).queryByRole("option", { name: "Bjørn Berg (Z999002)" })).not.toBeNull();
      expect(within(dialog).queryByRole("option", { name: "Åse Hansen (Z999001)" })).toBeNull();
      expect(within(dialog).queryByRole("option", { name: "Nora Nordli (Z999010)" })).toBeNull();
    });

    it("lar lederen velge saksbehandlere uten kjent enhet under Annen enhet", async () => {
      const { tildel } = renderLeder(undefined, {
        enheter: mottakerValg.enheter,
        mottakere: [
          ...mottakerValg.mottakere,
          { navIdent: "Z999020", navn: "Uten Enhet", enhetId: null, enhetNavn: null },
          { navIdent: "Z999021", navn: "Ukonfigurert", enhetId: "ukjent-nom-id", enhetNavn: "X" },
        ],
      });

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      await velgMottaker(dialog, "__annen", "Uten", "Uten Enhet (Z999020)");
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      await waitFor(() => expect(tildel).toHaveBeenCalledTimes(1));
      const kall = (tildel.mock.calls[0] as unknown as [{ request: Request }])[0];
      expect((await kall.request.formData()).get("navIdent")).toBe("Z999020");
    });

    it("skjuler Annen enhet når alle mottakere har en kjent enhet", async () => {
      renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");

      expect(within(dialog).queryByRole("option", { name: "Annen enhet" })).toBeNull();
    });

    it("viser feilen fra tildelingen og holder dialogen åpen", async () => {
      renderLeder({
        ok: false,
        feil: "Saken er allerede påbegynt og kan ikke flyttes til en annen.",
      });

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      await velgMottaker(dialog, "ost", "Bjørn", "Bjørn Berg (Z999002)");
      fireEvent.click(within(dialog).getByRole("button", { name: "Lagre" }));

      expect(await within(dialog).findByText(/allerede påbegynt/)).not.toBeNull();
      expect(screen.getByRole("dialog")).not.toBeNull();
    });

    it("lukker dialogen uten å sende ved Avbryt", async () => {
      const { tildel } = renderLeder();

      await velgIMeny("200001", "Endre tildeling");
      const dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Avbryt" }));

      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(tildel).not.toHaveBeenCalled();
    });
  });

  describe("paginering", () => {
    const tjue = Array.from({ length: 20 }, (_, i) =>
      kandidat(String(300000 + i), "IKKE_PABEGYNT"),
    );

    it("viser antall og sidevelger når det er flere sider", () => {
      renderSide(lagLister({ liste: lagSide(tjue, 2, 3, 50) }));

      expect(screen.getByText("Viser 21–40 av 50")).not.toBeNull();
      expect(screen.getByRole("button", { name: /^3$/ })).not.toBeNull();
    });

    it("bytter side ved å sette side i URL-en, og fjerner den på side 1", () => {
      renderSide(lagLister({ liste: lagSide(tjue, 2, 3, 50) }), "/migrering?side=2");

      fireEvent.click(screen.getByRole("button", { name: /^3$/ }));
      expect(screen.getByTestId("sok").textContent).toBe("side=3");

      fireEvent.click(screen.getByRole("button", { name: /^1$/ }));
      expect(screen.getByTestId("sok").textContent).toBe("");
    });

    it("beholder filteret når listen bytter side", () => {
      renderSide(
        lagLister({ liste: lagSide(tjue, 1, 3, 50) }),
        "/migrering?status=UNDER_MIGRERING",
      );

      fireEvent.click(screen.getByRole("button", { name: /^2$/ }));
      expect(screen.getByTestId("sok").textContent).toBe("status=UNDER_MIGRERING&side=2");
    });

    it("viser antall, men ingen sidevelger når alt er på én side", () => {
      renderSide(lagLister({ liste: lagSide(tjue, 1, 1, 20) }));

      expect(screen.getByText("Viser 1–20 av 20")).not.toBeNull();
      expect(screen.queryByRole("button", { name: /^2$/ })).toBeNull();
    });

    it("viser ingen sidetekst når listen er tom", () => {
      renderSide(lagLister());

      expect(screen.queryByText(/^Viser /)).toBeNull();
    });
  });

  describe("Skal ikke flyttes", () => {
    it("krever begrunnelse før saken markeres", async () => {
      const { tildel } = renderSide(
        lagLister({ liste: lagSide([kandidat("100245", "IKKE_PABEGYNT")]) }),
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Marker PID 100245 som skal ikke flyttes" }),
      );
      fireEvent.click(await screen.findByRole("button", { name: "Bekreft" }));

      expect(await screen.findByText("Du må velge en begrunnelse")).not.toBeNull();
      for (const navn of ["Duplikat", "Feilregistrering", "Allerede flyttet"]) {
        expect(screen.getByRole("radio", { name: navn })).not.toBeNull();
      }
      expect(screen.getAllByRole("radio")).toHaveLength(3);
      expect(tildel).not.toHaveBeenCalled();
    });

    it("sender valgt begrunnelse og kunngjør markeringen", async () => {
      const { tildel } = renderSide(
        lagLister({ liste: lagSide([kandidat("100245", "IKKE_PABEGYNT")]) }),
        "/migrering",
        { ok: true, intent: "skal-ikke-flyttes", kandidatId: "UTREDNING:100245" },
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Marker PID 100245 som skal ikke flyttes" }),
      );
      fireEvent.click(await screen.findByRole("radio", { name: "Duplikat" }));
      fireEvent.click(screen.getByRole("button", { name: "Bekreft" }));

      await waitFor(() => expect(tildel).toHaveBeenCalledTimes(1));
      const skjema = (tildel.mock.calls[0] as unknown as [{ request: Request }])[0].request;
      const data = await skjema.formData();
      expect(data.get("intent")).toBe("skal-ikke-flyttes");
      expect(data.get("begrunnelse")).toBe("DUPLIKAT");
      expect(data.get("kandidatId")).toBe("UTREDNING:100245");
      expect(
        await screen.findByText("PID 100245 er markert som «Skal ikke flyttes»."),
      ).not.toBeNull();
    });

    it("viser feilmelding og lar saken stå når lagringen feiler", async () => {
      renderSide(
        lagLister({ liste: lagSide([kandidat("100245", "IKKE_PABEGYNT")]) }),
        "/migrering",
        { ok: false, intent: "skal-ikke-flyttes", status: 409 },
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Marker PID 100245 som skal ikke flyttes" }),
      );
      fireEvent.click(await screen.findByRole("radio", { name: "Allerede flyttet" }));
      fireEvent.click(screen.getByRole("button", { name: "Bekreft" }));

      expect(await screen.findByText(/allerede påbegynt, flyttet eller markert/)).not.toBeNull();
      expect(screen.getByRole("dialog")).not.toBeNull();
    });

    it("tilbyr bare markering for saker som ikke er startet", () => {
      renderSide(lagLister({ liste: lagSide([kandidat("100246", "UNDER_MIGRERING", 1182)]) }));

      expect(screen.queryByRole("button", { name: /som skal ikke flyttes/ })).toBeNull();
    });

    it("viser sammenfoldet tabell med begrunnelse og angreknapp", async () => {
      const markert = kandidat("100250", "SKAL_IKKE_FLYTTES", null, {
        ikkeFlyttes: {
          begrunnelse: "FEILREGISTRERING",
          navIdent: "L999999",
          tidspunkt: "2026-12-15T10:00:00Z",
        },
      });
      const { tildel } = renderSide(
        lagLister({ skalIkkeFlyttes: lagSide([markert]) }),
        "/migrering",
        { ok: true, intent: "angre-skal-ikke-flyttes", kandidatId: "UTREDNING:100250" },
      );

      expect(
        screen.getByRole("heading", { level: 2, name: "Skal ikke flyttes (1)" }),
      ).not.toBeNull();
      const knapp = screen
        .getAllByRole("button")
        .find((b) => b.getAttribute("aria-expanded") === "false");
      if (!knapp) throw new Error("Fant ikke knappen som folder ut tabellen");
      fireEvent.click(knapp);

      const tabell = nærmeste(screen.getByRole("columnheader", { name: "Begrunnelse" }), "table");
      expect(within(tabell).queryByRole("columnheader", { name: "Status" })).toBeNull();
      expect(screen.getByText("Feilregistrering")).not.toBeNull();

      fireEvent.click(
        screen.getByRole("button", { name: "Angre «Skal ikke flyttes» for PID 100250" }),
      );
      await waitFor(() => expect(tildel).toHaveBeenCalledTimes(1));
      expect(await screen.findByText("PID 100250 er flyttet tilbake til listen.")).not.toBeNull();
    });

    it("skjuler tabellen når ingen saker er markert", () => {
      renderSide(lagLister());

      expect(screen.queryByRole("heading", { name: /Skal ikke flyttes \(/ })).toBeNull();
    });
  });

  it("viser filtrene bak en knapp i et flytende panel på smal skjerm", async () => {
    const opprinnelig = window.matchMedia;
    window.matchMedia = ((spørring: string) => ({
      matches: false,
      media: spørring,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    try {
      renderSide(
        lagLister({ filter: { status: ["UNDER_MIGRERING"], enhet: null, ansvarlig: null } }),
      );

      expect(screen.queryByRole("group", { name: "Filtrer saker" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Filtre (1)" }));
      expect(await screen.findByRole("dialog", { name: "Filtrer saker" })).not.toBeNull();
    } finally {
      window.matchMedia = opprinnelig;
    }
  });
});
