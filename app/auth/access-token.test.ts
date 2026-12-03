import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetToken = vi.fn();
const mockValidateToken = vi.fn();
const mockRequestOboToken = vi.fn();

vi.mock("@navikt/oasis", () => ({
  getToken: (...args: unknown[]) => mockGetToken(...args),
  validateToken: (...args: unknown[]) => mockValidateToken(...args),
  requestOboToken: (...args: unknown[]) => mockRequestOboToken(...args),
}));

const state = vi.hoisted(() => ({
  isDev: false,
  env: { CLUSTER: "prod-gcp", DEVELOPMENT_OAUTH_TOKEN: undefined as string | undefined },
}));

vi.mock("~/config/env.server", () => ({
  get env() {
    return state.env;
  },
  get isDev() {
    return state.isDev;
  },
}));

vi.mock("~/logging/logging", () => ({ logger: { warn: vi.fn(), error: vi.fn() } }));

import { hentOboTokenForApi } from "./access-token";

const AUDIENCE = "api://prod-gcp.team-esyfo.lumi-api/.default";

function lagRequest(authorization?: string) {
  return new Request("http://watson-sak/api/lumi/feedback", {
    headers: authorization ? { Authorization: authorization } : {},
  });
}

describe("hentOboTokenForApi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.isDev = false;
    state.env.DEVELOPMENT_OAUTH_TOKEN = undefined;
    mockGetToken.mockReturnValue("innkommende");
    mockValidateToken.mockResolvedValue({ ok: true, payload: { NAVident: "Z123456" } });
    mockRequestOboToken.mockResolvedValue({ ok: true, token: "obo" });
  });

  it("returnerer OBO-token og NAV-ident ved gyldig token", async () => {
    const resultat = await hentOboTokenForApi(lagRequest("Bearer innkommende"), AUDIENCE);

    expect(resultat).toEqual({ ok: true, token: "obo", navIdent: "Z123456" });
    expect(mockRequestOboToken).toHaveBeenCalledWith("innkommende", AUDIENCE);
  });

  it("returnerer uautentisert uten token, uten å kaste redirect", async () => {
    mockGetToken.mockReturnValue(null);

    const resultat = await hentOboTokenForApi(lagRequest(), AUDIENCE);

    expect(resultat).toEqual({ ok: false, grunn: "uautentisert" });
    expect(mockValidateToken).not.toHaveBeenCalled();
  });

  it("returnerer uautentisert ved ugyldig token", async () => {
    mockValidateToken.mockResolvedValue({ ok: false, error: new Error("utløpt") });

    const resultat = await hentOboTokenForApi(lagRequest("Bearer x"), AUDIENCE);

    expect(resultat).toEqual({ ok: false, grunn: "uautentisert" });
    expect(mockRequestOboToken).not.toHaveBeenCalled();
  });

  it("returnerer obo_feil når tokenveksling feiler", async () => {
    mockRequestOboToken.mockResolvedValue({ ok: false, error: new Error("nei") });

    const resultat = await hentOboTokenForApi(lagRequest("Bearer x"), AUDIENCE);

    expect(resultat).toEqual({ ok: false, grunn: "obo_feil" });
  });

  it("bruker DEVELOPMENT_OAUTH_TOKEN lokalt", async () => {
    state.isDev = true;
    state.env.DEVELOPMENT_OAUTH_TOKEN = "lokalt-token";

    const resultat = await hentOboTokenForApi(lagRequest(), AUDIENCE);

    expect(resultat).toEqual({ ok: true, token: "lokalt-token", navIdent: null });
    expect(mockGetToken).not.toHaveBeenCalled();
  });
});
