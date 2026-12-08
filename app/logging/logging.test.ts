import { trace, TraceFlags } from "@opentelemetry/api";
import { afterEach, describe, expect, it, vi } from "vitest";
import { logger } from "./logging";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("logger", () => {
  it("tar med aktiv trace og strukturerte felter i JSON", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(
      trace.wrapSpanContext({
        traceId: "1234567890abcdef1234567890abcdef",
        spanId: "1234567890abcdef",
        traceFlags: TraceFlags.SAMPLED,
      }),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    logger.error("Teknisk feil", { status: 503, feilId: "abc12345" });

    expect(JSON.parse(error.mock.calls[0][0] as string)).toMatchObject({
      level: "error",
      message: "Teknisk feil",
      app: "watson-sak",
      status: 503,
      feilId: "abc12345",
      trace_id: "1234567890abcdef1234567890abcdef",
      span_id: "1234567890abcdef",
    });
  });

  it("logger ikke ugyldig trace-ID eller exception-melding i produksjon", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    logger.warn("Backend-kall feilet", { feil: new Error("privat-response-body") });

    const ut = JSON.parse(warn.mock.calls[0][0] as string);
    expect(ut).not.toHaveProperty("trace_id");
    expect(ut.feil).toEqual({ name: "Error" });
    expect(warn.mock.calls[0][0]).not.toContain("privat-response-body");
  });
});
