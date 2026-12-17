import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackendFeilException } from "~/saker/api-core.server";
import { getSaksreferanse } from "~/saker/id";
import type { KontrollsakSaksbehandler, KontrollsakSteg } from "~/saker/types.backend";
import { hentFordelingssaker } from "~/testing/mock-store/alle-saker.server";
import {
  hentDokument,
  hentDokumentHistorikk,
  hentDokumenttreForSak,
  opprettDokument,
} from "~/testing/mock-store/dokumenter.server";
import { hentMockState, resetDefaultSession } from "~/testing/mock-store/session.server";
import type { Route } from "./+types/dokumenter.api";
import { action } from "./dokumenter.api";
import { MAL_NAVN } from "./maler";

const backendMocks = vi.hoisted(() => ({
  mockdata: true,
  hentKontrollsak: vi.fn(),
  opprettDokument: vi.fn(),
}));

vi.mock("~/config/env.server", () => ({
  get skalBrukeMockdata() {
    return backendMocks.mockdata;
  },
  env: { ENVIRONMENT: "local-mock" },
}));

vi.mock("~/auth/access-token", () => ({
  getBackendOboToken: vi.fn().mockResolvedValue("mock-token"),
}));

vi.mock("~/saker/api.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/saker/api.server")>()),
  hentKontrollsak: backendMocks.hentKontrollsak,
  opprettDokument: backendMocks.opprettDokument,
}));

vi.mock("~/auth/innlogget-bruker.server", () => ({
  hentInnloggetBruker: async () => ({
    navIdent: "Z999999",
    name: "Test Saksbehandler",
    preferredUsername: "test@nav.no",
    enhet: "4812",
  }),
}));

const testRequest = new Request("http://localhost");
function state() {
  return hentMockState(testRequest);
}

const eierMeg: KontrollsakSaksbehandler = {
  navIdent: "Z999999",
  navn: "Test Saksbehandler",
  enhet: "4812",
};
const annenSaksbehandler: KontrollsakSaksbehandler = {
  navIdent: "Z123456",
  navn: "Kari Nordmann",
  enhet: "4812",
};

function settOppSakMedDokument(opts: {
  eier: KontrollsakSaksbehandler | null;
  deltMed: KontrollsakSaksbehandler[];
  steg: KontrollsakSteg;
}) {
  const sak = hentFordelingssaker(state())[0];
  sak.saksbehandlere.eier = opts.eier;
  sak.saksbehandlere.deltMed = opts.deltMed;
  sak.steg = opts.steg;

  const ref = getSaksreferanse(sak.id);
  const { id: docId } = opprettDokument(state(), String(sak.id), "Test Saksbehandler");
  return { sak, ref, docId };
}

function deleteRequest(docId: string) {
  const formData = new FormData();
  formData.set("docId", docId);
  return new Request("http://localhost", { method: "DELETE", body: formData });
}

describe("dokumenter.api POST", () => {
  beforeEach(() => {
    resetDefaultSession();
    backendMocks.mockdata = true;
    vi.clearAllMocks();
  });

  it("oppretter et tomt dokument og redirecter til editoren", async () => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = eierMeg;
    sak.saksbehandlere.deltMed = [];
    sak.steg = "UTREDES";
    const ref = getSaksreferanse(sak.id);
    const antallFør = hentDokumenttreForSak(state(), String(sak.id)).length;

    const respons = (await action({
      request: new Request("http://localhost", { method: "POST" }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as Response;

    expect(respons.status).toBe(302);
    const location = respons.headers.get("Location") ?? "";
    expect(location).toMatch(new RegExp(`^/saker/${ref}/dokumenter/.+`));

    const tre = hentDokumenttreForSak(state(), String(sak.id));
    expect(tre.length).toBe(antallFør + 1);

    const nyId = location.split("/").at(-1) as string;
    expect(hentDokument(state(), String(sak.id), nyId)?.tittel).toBe("Uten tittel");
  });

  it("lagrer den urørte malen som første historikkpunkt", async () => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = eierMeg;
    sak.saksbehandlere.deltMed = [];
    sak.steg = "UTREDES";
    const ref = getSaksreferanse(sak.id);
    const formData = new FormData();
    formData.set("malId", "arbeid");
    formData.set("erStraffesak", "false");

    const respons = (await action({
      request: new Request("http://localhost", { method: "POST", body: formData }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as Response;
    const docId = respons.headers.get("Location")?.split("/").at(-1);
    if (!docId) throw new Error("Mangler dokument-id i redirect");

    const dokument = hentDokument(state(), String(sak.id), docId);
    const historikk = hentDokumentHistorikk(state(), String(sak.id), docId);
    expect(historikk).toHaveLength(1);
    expect(historikk[0]).toMatchObject({
      tittel: "Kontrollrapport – Arbeid",
      innhold: dokument?.innhold,
    });
  });

  it.each([
    { malId: "anmeldelse", steg: "UTREDES" },
    { malId: "arbeid", steg: "STRAFFERETTSLIG_VURDERING" },
  ] as const)("tillater $malId i steg $steg", async ({ malId, steg }) => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = eierMeg;
    sak.saksbehandlere.deltMed = [];
    sak.steg = steg;
    const ref = getSaksreferanse(sak.id);
    const formData = new FormData();
    formData.set("malId", malId);

    const respons = (await action({
      request: new Request("http://localhost", { method: "POST", body: formData }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as Response;
    const docId = respons.headers.get("Location")?.split("/").at(-1) ?? "";

    expect(respons.status).toBe(302);
    expect(hentDokument(state(), String(sak.id), docId)?.tittel).toBe(MAL_NAVN[malId]);
  });

  it("oppretter anmeldelse i strafferettslig vurdering", async () => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = eierMeg;
    sak.saksbehandlere.deltMed = [];
    sak.steg = "STRAFFERETTSLIG_VURDERING";
    const ref = getSaksreferanse(sak.id);
    const formData = new FormData();
    formData.set("malId", "anmeldelse");

    const respons = (await action({
      request: new Request("http://localhost", { method: "POST", body: formData }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as Response;
    const docId = respons.headers.get("Location")?.split("/").at(-1) ?? "";

    expect(hentDokument(state(), String(sak.id), docId)?.tittel).toBe("Anmeldelse");
  });

  it("avviser opprettelse uten redigeringstilgang med 403", async () => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = annenSaksbehandler;
    sak.saksbehandlere.deltMed = [];
    sak.steg = "UTREDES";
    const ref = getSaksreferanse(sak.id);

    await expect(
      action({
        request: new Request("http://localhost", { method: "POST" }),
        params: { sakId: ref },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("avviser opprettelse når saken har steg Opprettet", async () => {
    const sak = hentFordelingssaker(state())[0];
    sak.saksbehandlere.eier = eierMeg;
    sak.saksbehandlere.deltMed = [];
    sak.steg = "OPPRETTET";
    const ref = getSaksreferanse(sak.id);

    await expect(
      action({
        request: new Request("http://localhost", { method: "POST" }),
        params: { sakId: ref },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("returnerer teknisk feilsvar ved backendfeil under lagring", async () => {
    const sak = hentFordelingssaker(state())[0];
    const ref = getSaksreferanse(sak.id);
    backendMocks.mockdata = false;
    backendMocks.hentKontrollsak.mockResolvedValue({ steg: "UTREDES" });
    backendMocks.opprettDokument.mockRejectedValue(
      new BackendFeilException(500, "Skal ikke vises i svaret"),
    );

    const svar = (await action({
      request: new Request("http://localhost", { method: "POST" }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as {
      init?: ResponseInit;
      data?: { ok: boolean; teknisk?: boolean; feilId?: string; feil?: string };
    };

    expect(svar.init?.status).toBe(500);
    expect(svar.data).toMatchObject({ ok: false, teknisk: true });
    expect(svar.data?.feilId).toMatch(/^[0-9a-f]{8}$/);
    expect(JSON.stringify(svar.data)).not.toContain("Skal ikke vises i svaret");
  });
});

describe("dokumenter.api DELETE", () => {
  beforeEach(() => {
    resetDefaultSession();
    backendMocks.mockdata = true;
    vi.clearAllMocks();
  });

  it("sletter dokumentet når eier har tilgang på aktiv sak", async () => {
    const { sak, ref, docId } = settOppSakMedDokument({
      eier: eierMeg,
      deltMed: [],
      steg: "UTREDES",
    });

    const resultat = await action({
      request: deleteRequest(docId),
      params: { sakId: ref },
    } as Route.ActionArgs);

    expect(resultat).toEqual({ ok: true });
    expect(hentDokument(state(), String(sak.id), docId)).toBeUndefined();
  });

  it("redirecter til oppgitt intern URL etter sletting", async () => {
    const { sak, ref, docId } = settOppSakMedDokument({
      eier: eierMeg,
      deltMed: [],
      steg: "UTREDES",
    });

    const formData = new FormData();
    formData.set("docId", docId);
    formData.set("redirectTo", `/saker/${ref}`);

    const respons = (await action({
      request: new Request("http://localhost", { method: "DELETE", body: formData }),
      params: { sakId: ref },
    } as Route.ActionArgs)) as Response;

    expect(respons.status).toBe(302);
    expect(respons.headers.get("Location")).toBe(`/saker/${ref}`);
    expect(hentDokument(state(), String(sak.id), docId)).toBeUndefined();
  });

  it.each([
    "https://evil.example.com",
    "//evil.example.com",
    "/\\evil.example.com",
    "/\t/evil.example.com",
    "/\n/evil.example.com",
    "/\r/evil.example.com",
  ])("ignorerer redirectTo som ikke er en trygg intern URL (%s)", async (redirectTo) => {
    const { ref, docId } = settOppSakMedDokument({
      eier: eierMeg,
      deltMed: [],
      steg: "UTREDES",
    });

    const formData = new FormData();
    formData.set("docId", docId);
    formData.set("redirectTo", redirectTo);

    const resultat = await action({
      request: new Request("http://localhost", { method: "DELETE", body: formData }),
      params: { sakId: ref },
    } as Route.ActionArgs);

    expect(resultat).toEqual({ ok: true });
  });

  it("avviser sletting uten tilgang med 403", async () => {
    const { ref, docId } = settOppSakMedDokument({
      eier: annenSaksbehandler,
      deltMed: [],
      steg: "UTREDES",
    });

    await expect(
      action({ request: deleteRequest(docId), params: { sakId: ref } } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("avviser sletting på avsluttet sak med 403", async () => {
    const { ref, docId } = settOppSakMedDokument({
      eier: eierMeg,
      deltMed: [],
      steg: "AVSLUTTET",
    });

    await expect(
      action({ request: deleteRequest(docId), params: { sakId: ref } } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("avviser sletting når saken har steg Opprettet", async () => {
    const { ref, docId } = settOppSakMedDokument({
      eier: eierMeg,
      deltMed: [],
      steg: "OPPRETTET",
    });

    await expect(
      action({ request: deleteRequest(docId), params: { sakId: ref } } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("svarer 404 når dokumentet ikke finnes", async () => {
    const { ref } = settOppSakMedDokument({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    await expect(
      action({ request: deleteRequest("finnes-ikke"), params: { sakId: ref } } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 404 } });
  });

  it("avviser metoder utenom POST/DELETE med 405", async () => {
    const { ref } = settOppSakMedDokument({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    await expect(
      action({
        request: new Request("http://localhost", { method: "PUT" }),
        params: { sakId: ref },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 405 } });
  });
});
