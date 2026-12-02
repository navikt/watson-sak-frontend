import { beforeEach, describe, expect, it, vi } from "vitest";
import { hentInnloggetBruker } from "~/auth/innlogget-bruker.server";
import { hentAlleSaker } from "~/saker/mock-alle-saker.server";
import { hentMockState } from "~/testing/mock-store/session.server";
import { hentMockKandidaterMedStatus, mockMigreringKilde } from "./migrering-kilde-mock.server";

vi.mock("~/auth/innlogget-bruker.server", () => ({ hentInnloggetBruker: vi.fn() }));
vi.mock("~/saker/mock-alle-saker.server", () => ({ hentAlleSaker: vi.fn() }));
vi.mock("~/testing/mock-store/session.server", () => ({ hentMockState: vi.fn() }));

const request = new Request("http://localhost/migrering");
const state = {
  kontrollsaker: [] as Array<Record<string, unknown>>,
  mineKontrollsaker: [] as Array<Record<string, unknown>>,
  migreringTildelinger: new Map<string, string>(),
};
const bruker = { navIdent: "Z999999", name: "Testbruker", enhet: "Analyse", erLeder: false };

function settOppSak(sak: Record<string, unknown>) {
  state.kontrollsaker = [sak];
  state.mineKontrollsaker = [];
  vi.mocked(hentAlleSaker).mockReturnValue(state.kontrollsaker as never);
}

beforeEach(() => {
  vi.clearAllMocks();
  state.kontrollsaker = [];
  state.mineKontrollsaker = [];
  state.migreringTildelinger.clear();
  vi.mocked(hentMockState).mockReturnValue(state as never);
  vi.mocked(hentInnloggetBruker).mockResolvedValue(bruker as never);
  vi.mocked(hentAlleSaker).mockReturnValue([] as never);
});

describe("mockMigreringKilde allerede flyttet", () => {
  it("merker også ansattkandidater med kontrollsaken de allerede er overført til", async () => {
    vi.mocked(hentInnloggetBruker).mockResolvedValue({ ...bruker, erLeder: true } as never);
    settOppSak({
      id: 700,
      personNavn: "Ansattperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: "700002",
      legacyKilde: "UTREDNING",
    });

    const resultat = await mockMigreringKilde(request).hentLister({
      side: 1,
      filter: { status: [], enhet: null, ansvarlig: null },
    } as never);
    const kandidat = resultat.liste.kandidater.find((k) => k.kandidatId === "UTREDNING:700002");

    expect(kandidat?.alleredeMigrertTilKontrollsakId).toBe(700);
  });

  it("forhåndsviser verdier fra målsaken og kandidaten", async () => {
    settOppSak({
      id: 42,
      personNavn: "Testperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: null,
      legacyKilde: null,
    });

    const resultat = await mockMigreringKilde(request).forhandsvisAlleredeFlyttet(
      "SV:100245",
      "42",
    );

    expect(resultat).toMatchObject({
      ok: true,
      data: {
        sakId: 42,
        navn: "Testperson",
        personIdent: "12345678901",
        opprettet: "2025-02-01T10:00:00Z",
        nyOpprettet: "2023-08-01",
        legacyPid: "",
        nyLegacyPid: "100245",
      },
    });
  });

  it("returnerer 404 for en målsak som mangler", async () => {
    const resultat = await mockMigreringKilde(request).markerAlleredeFlyttet("SV:100245", "999999");

    expect(resultat).toEqual({ ok: false, status: 404 });
    expect(state.migreringTildelinger.size).toBe(0);
  });

  it("returnerer 409 når målsaken allerede har legacy-data", async () => {
    settOppSak({
      id: 100245,
      personNavn: "Testperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: "eldre-pid",
      legacyKilde: "UTREDNING",
    });

    const resultat = await mockMigreringKilde(request).forhandsvisAlleredeFlyttet(
      "SV:100245",
      "100245",
    );

    expect(resultat).toEqual({ ok: false, status: 409 });
  });

  it("returnerer 409 når kandidaten ikke er ubehandlet", async () => {
    settOppSak({
      id: 42,
      personNavn: "Testperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: null,
      legacyKilde: null,
    });

    const resultat = await mockMigreringKilde(request).markerAlleredeFlyttet(
      "UTREDNING:100245",
      "42",
    );

    expect(resultat).toEqual({ ok: false, status: 409 });
    expect(state.migreringTildelinger.size).toBe(0);
  });

  it("lagrer koblingen og oppdaterer målsaken etter vellykket flytting", async () => {
    const sak = {
      id: 42,
      personNavn: "Testperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: null,
      legacyKilde: null,
    };
    settOppSak(sak);

    const resultat = await mockMigreringKilde(request).markerAlleredeFlyttet("SV:100245", "42");

    expect(resultat).toEqual({ ok: true });
    expect(sak).toMatchObject({
      legacyKilde: "SV",
      legacyPid: "100245",
      opprettet: "2023-08-01T12:00:00Z",
    });
    expect(state.migreringTildelinger.get("__ALLEREDE_FLYTTET__:SV:100245")).toBe("42");
  });

  it("lar bare én samtidig lagring koble kandidaten til samme sak", async () => {
    const sak = {
      id: 42,
      personNavn: "Testperson",
      personIdent: "12345678901",
      opprettet: "2025-02-01T10:00:00Z",
      legacyPid: null,
      legacyKilde: null,
    };
    settOppSak(sak);

    const [første, andre] = await Promise.all([
      mockMigreringKilde(request).markerAlleredeFlyttet("SV:100245", "42"),
      mockMigreringKilde(request).markerAlleredeFlyttet("SV:100245", "42"),
    ]);

    expect([første, andre].filter((resultat) => resultat.ok)).toHaveLength(1);
    expect([første, andre].filter((resultat) => !resultat.ok)).toEqual([
      { ok: false, status: 409 },
    ]);
    expect(
      hentMockKandidaterMedStatus(request, bruker as never).find(
        (k) => k.kandidatId === "SV:100245",
      ),
    ).toMatchObject({
      migreringsstatus: "FULLSTENDIG",
      alleredeMigrertTilKontrollsakId: 42,
    });
  });
});
