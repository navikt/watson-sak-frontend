import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  info: vi.fn(),
  error: vi.fn(),
}));
vi.mock("~/auth/access-token", () => ({ getBackendOboToken: vi.fn().mockResolvedValue("token") }));
vi.mock("~/auth/session-utløpt.server", () => ({
  kastHvisUtlogget: vi.fn(),
  erUtloggetFeil: vi.fn().mockReturnValue(false),
}));
vi.mock("~/config/env.server", () => ({
  BACKEND_API_URL: "http://localhost:8080",
  env: { ENVIRONMENT: "prod" },
}));
vi.mock("~/logging/logging", () => ({
  logger: { info: mocks.info, error: mocks.error, warn: vi.fn() },
}));

import { httpMigreringKilde } from "./migrering-kilde-http.server";

const request = new Request("http://localhost/migrering");

describe("forhandsvisAlleredeFlyttet og markerAlleredeFlyttet", () => {
  beforeEach(() => {
    mocks.info.mockReset();
    mocks.error.mockReset();
  });
  afterEach(() => vi.unstubAllGlobals());

  const svarMed = (status: number) =>
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));

  it.each([404, 409] as const)(
    "logger %i som info, siden modalen håndterer det",
    async (status) => {
      svarMed(status);
      const forhåndsvisning = await httpMigreringKilde(request).forhandsvisAlleredeFlyttet(
        "UTREDNING:200001",
        "1",
      );
      const markering = await httpMigreringKilde(request).markerAlleredeFlyttet(
        "UTREDNING:200001",
        "1",
      );

      expect(forhåndsvisning).toEqual({ ok: false, status });
      expect(markering).toEqual({ ok: false, status });
      expect(mocks.info).toHaveBeenCalledWith(expect.stringContaining("som allerede flyttet"), {
        status,
      });
      expect(mocks.error).not.toHaveBeenCalled();
    },
  );

  it.each([400, 403])("logger %i som error", async (status) => {
    svarMed(status);
    const svar = await httpMigreringKilde(request).forhandsvisAlleredeFlyttet(
      "UTREDNING:200001",
      "1",
    );

    expect(svar).toEqual({ ok: false, status: "feil" });
    expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("som allerede flyttet"), {
      status,
    });
    expect(mocks.info).not.toHaveBeenCalled();
  });
});
