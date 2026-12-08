import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/config/env.server", () => ({
  BACKEND_API_URL: "http://watson-admin-api",
}));

import { hentBrukerAktivitet, INGEN_BRUKERAKTIVITET } from "./aktivitet.server";

describe("hentBrukerAktivitet", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returnerer brukeraktivitet ved gyldig 200-respons", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          harEgneSaker: true,
          harOpprettetSak: false,
          harFlyttetSak: true,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock;

    const resultat = await hentBrukerAktivitet("test-token");

    expect(resultat).toEqual({
      harEgneSaker: true,
      harOpprettetSak: false,
      harFlyttetSak: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/api/innlogget-bruker/aktivitet"),
      expect.objectContaining({
        headers: { Authorization: "Bearer test-token" },
      }),
    );
  });

  it("faller stille tilbake til ingen aktivitet ved 500-feil", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 500 }));

    const resultat = await hentBrukerAktivitet("test-token");

    expect(resultat).toEqual(INGEN_BRUKERAKTIVITET);
  });

  it("faller stille tilbake til ingen aktivitet ved nettverksfeil", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("Nettverksfeil"));

    const resultat = await hentBrukerAktivitet("test-token");

    expect(resultat).toEqual(INGEN_BRUKERAKTIVITET);
  });

  it("faller stille tilbake til ingen aktivitet ved ugyldig skjema", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ harEgneSaker: "ja" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const resultat = await hentBrukerAktivitet("test-token");

    expect(resultat).toEqual(INGEN_BRUKERAKTIVITET);
  });
});
