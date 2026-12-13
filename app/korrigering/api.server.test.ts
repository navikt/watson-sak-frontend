import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("~/config/env.server", () => ({
  BACKEND_API_URL: "https://backend.test",
  env: { ENVIRONMENT: "dev" },
}));

const skjema = {
  sakId: 42,
  versjon: 3,
  tilSteg: "FORVALTNING" as const,
  begrunnelse: "Flyttet ved en feil",
  referanse: "Porten 1",
  meldtAvNavIdent: "Z123456",
};

const korrigering = {
  sakId: 42,
  fraSteg: "STRAFFERETTSLIG_VURDERING",
  tilSteg: "FORVALTNING",
  nyStatus: "VENTER_PA_VEDTAK",
  korrigerteHendelser: [
    {
      hendelseId: "00000000-0000-4000-8000-000000000001",
      hendelsestype: "SAK_STATUS_ENDRET",
      tidspunkt: "2026-12-01T10:00:00Z",
      gammeltSteg: "FORVALTNING",
      nyttSteg: "STRAFFERETTSLIG_VURDERING",
    },
  ],
  nullstilteResultater: [],
  korrigeringHendelseId: "00000000-0000-4000-8000-000000000002",
};

function svar(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("korrigering api.server", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sender korrigeringen med alle feltene til backend", async () => {
    const fetchMock = vi.fn().mockResolvedValue(svar(korrigering));
    vi.stubGlobal("fetch", fetchMock);

    const { korriger } = await import("./api.server");
    const resultat = await korriger("token-123", skjema);

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://backend.test/api/v1/admin/kontrollsaker/42/korrigering");
    expect(options.method).toBe("POST");
    expect(options.headers).toMatchObject({ Authorization: "Bearer token-123" });
    expect(JSON.parse(options.body as string)).toEqual({
      tilSteg: "FORVALTNING",
      versjon: 3,
      begrunnelse: "Flyttet ved en feil",
      referanse: "Porten 1",
      meldtAvNavIdent: "Z123456",
    });
    expect(resultat).toMatchObject({ tilSteg: "FORVALTNING" });
  });

  it("forhåndsvisningen sender bare målsteg og versjon", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(svar({ ...korrigering, korrigeringHendelseId: null }));
    vi.stubGlobal("fetch", fetchMock);

    const { forhandsvisKorrigering } = await import("./api.server");
    await forhandsvisKorrigering("token-123", skjema);

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://backend.test/api/v1/admin/kontrollsaker/42/korrigering/forhandsvisning",
    );
    expect(JSON.parse(options.body as string)).toEqual({ tilSteg: "FORVALTNING", versjon: 3 });
  });

  it("viser forklaringen fra backend når saken ikke kan korrigeres", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          svar({ detail: "Saken er i bero og må tas ut av bero før den kan korrigeres" }, 409),
        ),
    );

    const { korriger } = await import("./api.server");

    expect(await korriger("token-123", skjema)).toEqual({
      avvist: true,
      melding: "Saken er i bero og må tas ut av bero før den kan korrigeres",
    });
  });

  it.each([
    [403, "Du har ikke tilgang til å korrigere saker."],
    [404, "Fant ingen sak med denne saks-ID-en."],
  ])("gir en melding til brukeren ved %s", async (status, melding) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(svar({}, status)));

    const { hentKorrigeringsgrunnlag } = await import("./api.server");

    expect(await hentKorrigeringsgrunnlag("token-123", 42)).toEqual({ avvist: true, melding });
  });

  it("kaster teknisk feil ved 500", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(svar({}, 500)));

    const { hentKorrigeringsgrunnlag } = await import("./api.server");

    await expect(hentKorrigeringsgrunnlag("token-123", 42)).rejects.toThrow(
      "Kunne ikke korrigere saken.",
    );
  });
});
