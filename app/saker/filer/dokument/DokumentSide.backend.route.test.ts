import { data } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackendFeilException } from "~/saker/api-core.server";
import type { KontrollsakResponse } from "~/saker/types.backend";
import type { Route } from "./+types/DokumentSide.route";
import { lagListe } from "./kommentarer/kommentar-fixtures";
import { getBackendOboToken } from "~/auth/access-token";
import { hentMapperstier } from "../mapper/mapper.server";

const mockHentKontrollsak = vi.fn();
const mockHentDokument = vi.fn();
const mockHentDokumentHistorikk = vi.fn();
const mockHentKommentarliste = vi.fn();
const mockHentDokumentvariabler = vi.fn();
const mockLagreDokument = vi.fn();
const mockGjenopprettDokumentHistorikk = vi.fn();
const { brukerstatus } = vi.hoisted(() => ({
  brukerstatus: { erLesebruker: false },
}));

vi.mock("~/config/env.server", () => ({
  skalBrukeMockdata: false,
  env: { ENVIRONMENT: "dev" },
}));

vi.mock("~/auth/access-token", () => ({
  getBackendOboToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("~/auth/innlogget-bruker.server", () => ({
  hentInnloggetBruker: vi.fn().mockImplementation(async () => ({
    navIdent: "Z999999",
    name: "Test Saksbehandler",
    erLeder: false,
    erLesebruker: brukerstatus.erLesebruker,
  })),
}));

vi.mock("~/saker/api.server", () => ({
  hentKontrollsak: mockHentKontrollsak,
  hentDokument: mockHentDokument,
  hentDokumentHistorikk: mockHentDokumentHistorikk,
  hentDokumentvariabler: mockHentDokumentvariabler,
  lagreDokument: mockLagreDokument,
  gjenopprettDokumentHistorikk: mockGjenopprettDokumentHistorikk,
}));

vi.mock("../mapper/mapper.server", () => ({
  hentMapperstier: vi.fn(async () => []),
  hentMapperstierFraMock: () => [],
}));

vi.mock("./kommentarer/kommentarer.api.server", () => ({
  hentKommentarliste: mockHentKommentarliste,
}));

const sak = {
  id: 42,
  status: "UTREDES",
  personNavn: "Ola Nordmann",
  personIdent: "01010112345",
  enhet: "4812",
  dokumenter: [],
  saksbehandlere: {
    eier: { navIdent: "Z999999", navn: "Test Saksbehandler", enhet: "4812" },
    deltMed: [],
  },
} as unknown as KontrollsakResponse;

beforeEach(() => {
  brukerstatus.erLesebruker = false;
  // Standardverdi for alle grupper, slik at hver gruppe kan kjøres alene med `-t`.
  mockHentDokumentvariabler.mockReset().mockResolvedValue({ avdeling: "vest" });
});

describe("DokumentSide loader — kommentarfeil", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHentKontrollsak.mockResolvedValue(sak);
    mockHentDokument.mockResolvedValue({
      id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      tittel: "Rapport",
      innhold: [{ type: "p", children: [{ text: "Innhold" }] }],
      arkivert: null,
    });
    mockHentDokumentHistorikk.mockResolvedValue({ items: [] });
    mockHentKommentarliste.mockResolvedValue(lagListe());
  });

  it("bruker avdelingen backend løser, samme verdi som i PDF-en", async () => {
    const resultat = await hent();

    expect(resultat.variabelVerdier.avdeling).toBe("vest");
  });

  it("viser dokumentet uten avdeling når dokumentvariablene ikke kan hentes", async () => {
    mockHentDokumentvariabler.mockRejectedValue(new Error("Backend utilgjengelig"));

    const resultat = await hent();

    expect(resultat.dokument.id).toBeDefined();
    expect(resultat.variabelVerdier.avdeling).toBeUndefined();
  });

  it("lar utløpt sesjon ved henting av dokumentvariabler propagere", async () => {
    mockHentDokumentvariabler.mockRejectedValue(
      data("Sesjonen er utløpt. Logg inn på nytt.", { status: 401 }),
    );

    await expect(hent()).rejects.toMatchObject({ init: { status: 401 } });
  });

  it("viser dokumentet med retry-status ved ordinær kommentarfeil", async () => {
    mockHentKommentarliste.mockRejectedValue(new Error("Backend utilgjengelig"));

    const resultat = await hent();

    expect(resultat.kommentarinnlastingFeilet).toBe(true);
    expect(resultat.kommentarliste.traader).toEqual([]);
    expect(resultat.kommentarliste.kanKommentere).toBe(false);
  });

  it("lar utløpt sesjon propagere til rutens 401-håndtering", async () => {
    mockHentKommentarliste.mockRejectedValue(
      data("Sesjonen er utløpt. Logg inn på nytt.", { status: 401 }),
    );

    await expect(hent()).rejects.toMatchObject({ init: { status: 401 } });
  });

  it("returnerer kommentarer uten feilstatus når kallet lykkes", async () => {
    mockHentKommentarliste.mockResolvedValue(lagListe());

    const resultat = await hent();

    expect(resultat.kommentarinnlastingFeilet).toBe(false);
    expect(resultat.kommentarliste.traader).toHaveLength(1);
  });

  it("avviser Holmes før saksdata, dokument, historikk, kommentarer eller mapper hentes", async () => {
    brukerstatus.erLesebruker = true;

    await expect(hent()).rejects.toMatchObject({
      data: { avvisningsgrunn: "HOLMES_LESEBRUKER" },
      init: { status: 403 },
    });

    expect(getBackendOboToken).not.toHaveBeenCalled();
    expect(mockHentKontrollsak).not.toHaveBeenCalled();
    expect(mockHentDokument).not.toHaveBeenCalled();
    expect(mockHentDokumentHistorikk).not.toHaveBeenCalled();
    expect(mockHentKommentarliste).not.toHaveBeenCalled();
    expect(hentMapperstier).not.toHaveBeenCalled();
  });
});

describe("DokumentSide loader — avsluttet sak", () => {
  const avsluttetSak = {
    ...sak,
    steg: "AVSLUTTET",
    saksbehandlere: { eier: null, deltMed: [] },
  } as unknown as KontrollsakResponse;

  beforeEach(() => {
    vi.clearAllMocks();
    mockHentKontrollsak.mockResolvedValue(avsluttetSak);
    mockHentDokument.mockResolvedValue({
      id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      tittel: "Rapport",
      innhold: [{ type: "p", children: [{ text: "Innhold" }] }],
      arkivert: "2026-09-01T10:00:00",
    });
    mockHentKommentarliste.mockResolvedValue(lagListe());
  });

  it("viser arkivert dokument for saksbehandler uten direkte tilgang", async () => {
    mockHentDokumentHistorikk.mockRejectedValue(data("Dokument ikke funnet", { status: 404 }));

    const resultat = await hent();

    expect(resultat.dokument.id).toBe("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
    expect(resultat.dokumentHistorikk).toEqual([]);
    expect(resultat.kanRedigere).toBe(false);
    expect(resultat.kanEndreMapper).toBe(false);
  });

  it("avviser saksbehandler uten direkte tilgang på aktiv sak", async () => {
    mockHentKontrollsak.mockResolvedValue({ ...avsluttetSak, steg: "UTREDES" });
    mockHentDokumentHistorikk.mockResolvedValue({ items: [] });

    await expect(hent()).rejects.toMatchObject({ init: { status: 403 } });
  });
});

describe("DokumentSide loader — kanEndreMapper", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHentDokument.mockResolvedValue({
      id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      tittel: "Rapport",
      innhold: [{ type: "p", children: [{ text: "Innhold" }] }],
      arkivert: null,
    });
    mockHentDokumentHistorikk.mockResolvedValue({ items: [] });
    mockHentKommentarliste.mockResolvedValue(lagListe());
  });

  it("er sann for saksbehandler med direkte tilgang på aktiv sak", async () => {
    mockHentKontrollsak.mockResolvedValue({ ...sak, steg: "UTREDES" });

    const resultat = await hent();

    expect(resultat.kanEndreMapper).toBe(true);
  });

  it("er usann når saken er avsluttet", async () => {
    mockHentKontrollsak.mockResolvedValue({ ...sak, steg: "AVSLUTTET" });

    const resultat = await hent();

    expect(resultat.kanEndreMapper).toBe(false);
  });
});

describe("DokumentSide action — tekniske feil", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHentKontrollsak.mockResolvedValue({ ...sak, steg: "UTREDES" });
  });

  it("returnerer teknisk feilsvar ved backendfeil uten å sende dokumentinnhold tilbake", async () => {
    mockLagreDokument.mockRejectedValue(new BackendFeilException(500, "utilgjengelig"));

    const resultat = await lagre();

    expect(resultat).toMatchObject({
      init: { status: 500 },
      data: {
        ok: false,
        teknisk: true,
        feilId: expect.stringMatching(/^[0-9a-f]{8}$/),
      },
    });
    expect(JSON.stringify(resultat)).not.toContain("sensitivt dokumentinnhold");
  });
});

describe("DokumentSide action — lesebruker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHentKontrollsak.mockResolvedValue({ ...sak, steg: "UTREDES" });
  });

  it("avviser dokumentlagring før backend-kall", async () => {
    brukerstatus.erLesebruker = true;

    await expect(lagre()).rejects.toMatchObject({ init: { status: 403 } });

    expect(mockLagreDokument).not.toHaveBeenCalled();
  });

  it("avviser gjenoppretting av dokumenthistorikk før backend-kall", async () => {
    brukerstatus.erLesebruker = true;
    const { action } = await import("./dokumenthistorikk.api");
    const request = new Request("http://localhost", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        handling: "gjenopprett_historikkpunkt",
        historikkId: "historikk-1",
      }),
    });

    await expect(
      action({
        request,
        params: {
          sakId: "42",
          docId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
        },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });

    expect(mockGjenopprettDokumentHistorikk).not.toHaveBeenCalled();
  });
});

async function hent() {
  const { loader } = await import("./DokumentSide.server");
  return loader({
    request: new Request(
      "http://localhost/saker/42/dokumenter/3f2504e0-4f89-41d3-9a0c-0305e82c3301",
    ),
    params: { sakId: "42", docId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" },
  } as Route.LoaderArgs);
}

async function lagre() {
  const { action } = await import("./DokumentSide.server");
  return action({
    request: new Request(
      "http://localhost/saker/42/dokumenter/3f2504e0-4f89-41d3-9a0c-0305e82c3301",
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tittel: "Rapport",
          innhold: [{ type: "p", children: [{ text: "sensitivt dokumentinnhold" }] }],
        }),
      },
    ),
    params: { sakId: "42", docId: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" },
  } as Route.ActionArgs);
}
