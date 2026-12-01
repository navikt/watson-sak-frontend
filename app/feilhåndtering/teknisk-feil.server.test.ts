import { data } from "react-router";
import { trace, TraceFlags } from "@opentelemetry/api";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "~/logging/logging";
import { BackendFeilException } from "~/saker/api-core.server";
import {
  erTekniskFeil,
  erUsikker,
  hentEllerFeil,
  loggTekniskFeil,
  tekniskFeilSvar,
} from "./teknisk-feil.server";

vi.mock("~/config/env.server", () => ({
  BACKEND_API_URL: "http://backend",
  skalBrukeMockdata: false,
  env: { ENVIRONMENT: "local-dev" },
}));

afterEach(() => vi.restoreAllMocks());

const request = new Request("https://watson.intern.nav.no/saker/1?fnr=12345678901");

describe("erTekniskFeil", () => {
  it.each([
    ["500 fra backend", new BackendFeilException(500, "x"), true],
    ["503 fra backend", new BackendFeilException(503, "x"), true],
    ["nettverksfeil", new TypeError("fetch failed"), true],
    ["ugyldig svar", new Error("Ugyldig svar fra watson-admin-api"), true],
    ["403 fra backend", new BackendFeilException(403, "x"), false],
    ["409 fra backend", new BackendFeilException(409, "x"), false],
    ["401 som data()", data("Utlogget", { status: 401 }), false],
    ["redirect", new Response(null, { status: 302 }), false],
  ])("%s → %s", (_, feil, forventet) => {
    expect(erTekniskFeil(feil)).toBe(forventet);
  });
});

describe("loggTekniskFeil", () => {
  it("gjenbruker feil-ID og logger samme exception bare en gang", () => {
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "1234567890abcdef",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const feil = new BackendFeilException(500, "privat-response-body");

    const id = loggTekniskFeil(feil, { kontekst: "backend-kall" });
    expect(loggTekniskFeil(feil, { kontekst: "loader", request })).toBe(id);

    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(error.mock.calls)).not.toContain("privat-response-body");
  });

  it("en delt exception beholder egen feil-ID i A → B → A", () => {
    const active = vi.spyOn(trace, "getActiveSpan");
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const feil = new Error("privat-response-body");
    active.mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "1234567890abcdef",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );
    const forste = loggTekniskFeil(feil, { kontekst: "backend-kall" });
    active.mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "abcdef1234567890",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );

    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).not.toBe(forste);
    active.mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "1234567890abcdef",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );
    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).toBe(forste);
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("feil-ID utloeper etter fem minutter uten aa forlenge levetiden ved oppslag", () => {
    const tid = vi.spyOn(Date, "now").mockReturnValue(1000);
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "1234567890abcdef",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const feil = new Error("privat-response-body");
    const forste = loggTekniskFeil(feil, { kontekst: "backend-kall" });

    tid.mockReturnValue(1000 + 4 * 60 * 1000);
    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).toBe(forste);
    tid.mockReturnValue(1000 + 5 * 60 * 1000);
    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).not.toBe(forste);
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("en langlivet exception beholder maksimalt 64 spans", () => {
    const active = vi.spyOn(trace, "getActiveSpan");
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const feil = new Error("privat-response-body");
    const span = (n: number) =>
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: n.toString(16).padStart(16, "0"),
        traceFlags: TraceFlags.SAMPLED,
      });
    active.mockReturnValue(span(1));
    const forste = loggTekniskFeil(feil, { kontekst: "backend-kall" });
    for (let n = 2; n <= 65; n++) {
      active.mockReturnValue(span(n));
      loggTekniskFeil(feil, { kontekst: "backend-kall" });
    }
    active.mockReturnValue(span(1));

    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).not.toBe(forste);
    expect(error).toHaveBeenCalledTimes(66);
  });

  it("uten span logger vi heller to ganger enn aa miste en feil fra en annen request", () => {
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(undefined);
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});
    const feil = new Error("privat-response-body");
    const forste = loggTekniskFeil(feil, { kontekst: "backend-kall" });

    expect(loggTekniskFeil(feil, { kontekst: "backend-kall" })).not.toBe(forste);
    expect(error).toHaveBeenCalledTimes(2);
  });

  it("logger feil-ID, status og sti uten melding eller query", () => {
    const error = vi.spyOn(logger, "error").mockImplementation(() => {});

    const feilId = loggTekniskFeil(new BackendFeilException(500, "Fant ikke 12345678901"), {
      kontekst: "hente historikk",
      sakId: 1,
      request,
    });

    expect(feilId).toMatch(/^[0-9a-f]{8}$/);
    const loggdata = JSON.stringify(error.mock.calls);
    expect(loggdata).toContain(feilId);
    expect(loggdata).toContain('"sti":"/saker/1"');
    expect(loggdata).toContain('"status":500');
    expect(loggdata).not.toContain("12345678901");
  });
});

describe("hentEllerFeil", () => {
  it("gir ok med data", async () => {
    await expect(hentEllerFeil(async () => [1], { kontekst: "test" })).resolves.toEqual({
      status: "ok",
      data: [1],
    });
  });

  it("skiller manglende tilgang fra teknisk feil", async () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const ingenTilgang = await hentEllerFeil(
      async () => {
        throw new BackendFeilException(403, "x");
      },
      { kontekst: "test" },
    );
    const feil = await hentEllerFeil(
      async () => {
        throw new BackendFeilException(500, "x");
      },
      { kontekst: "test" },
    );

    expect(ingenTilgang).toEqual({ status: "ingenTilgang" });
    expect(feil).toEqual({ status: "feil", feilId: expect.stringMatching(/^[0-9a-f]{8}$/) });
  });

  it("bruker egne tilgangsstatuser", async () => {
    const utfall = await hentEllerFeil(
      async () => {
        throw new BackendFeilException(404, "x");
      },
      { kontekst: "test", ingenTilgangStatuser: [403, 404] },
    );
    expect(utfall).toEqual({ status: "ingenTilgang" });
  });

  it("kaster kjente feil videre", async () => {
    const utlogget = data("Utlogget", { status: 401 });
    await expect(
      hentEllerFeil(
        async () => {
          throw utlogget;
        },
        { kontekst: "test" },
      ),
    ).rejects.toBe(utlogget);
  });
});

describe("tekniskFeilSvar", () => {
  it("gir 500 med feil-ID og fast tekst", () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});
    const svar = tekniskFeilSvar(new TypeError("fetch failed"), { kontekst: "lagre" });

    expect(svar.init?.status).toBe(500);
    expect(svar.data).toMatchObject({ ok: false, teknisk: true });
    expect(svar.data.feil).not.toContain("fetch failed");
  });

  it("kaster 4xx videre", () => {
    const feil = new BackendFeilException(409, "Konflikt");
    expect(() => tekniskFeilSvar(feil, { kontekst: "lagre" })).toThrow(feil);
  });
});

describe("erUsikker", () => {
  it.each([
    ["500 fra backend", new BackendFeilException(500, "x"), false],
    ["503 fra backend", new BackendFeilException(503, "x"), false],
    ["data() med 500", data("x", { status: 500 }), false],
    ["502 fra ingressen", new BackendFeilException(502, "x"), true],
    ["504 fra ingressen", new BackendFeilException(504, "x"), true],
    ["nettverksfeil", new TypeError("fetch failed"), true],
    ["tidsavbrudd", new DOMException("Timeout", "TimeoutError"), true],
    ["svar som ikke lot seg tolke", new Error("Ugyldig svar fra watson-admin-api"), true],
    ["ugyldig JSON", new SyntaxError("Unexpected token <"), true],
  ])("%s → usikker=%s", (_, feil, forventet) => {
    expect(erUsikker(feil)).toBe(forventet);
  });

  it("settes på svaret fra tekniskFeilSvar", () => {
    vi.spyOn(logger, "error").mockImplementation(() => {});

    expect(
      tekniskFeilSvar(new BackendFeilException(500, "x"), { kontekst: "lagre" }).data,
    ).toMatchObject({
      usikker: false,
    });
    expect(
      tekniskFeilSvar(new TypeError("fetch failed"), { kontekst: "lagre" }).data,
    ).toMatchObject({
      usikker: true,
    });
  });
});
