import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionFunctionArgs } from "react-router";

const mockHentOboTokenForApi = vi.fn();
const mockHentAlleFeatureFlagg = vi.fn();
const mockLoggerWarn = vi.fn();

vi.mock("~/auth/access-token", () => ({
  hentOboTokenForApi: (...args: unknown[]) => mockHentOboTokenForApi(...args),
}));

vi.mock("~/feature-toggling/utils.server", () => ({
  hentAlleFeatureFlagg: (...args: unknown[]) => mockHentAlleFeatureFlagg(...args),
}));

vi.mock("~/logging/logging", () => ({
  logger: { warn: (...args: unknown[]) => mockLoggerWarn(...args), error: vi.fn(), info: vi.fn() },
}));

const mockEnv: Record<string, string | undefined> = {};
let mockSkalBrukeMockdata = false;

vi.mock("~/config/env.server", () => ({
  get env() {
    return mockEnv;
  },
  get skalBrukeMockdata() {
    return mockSkalBrukeMockdata;
  },
}));

import { action } from "./feedback.api";

const PROD_ORIGIN = "https://watson-sak.intern.nav.no";

function lagRequest({
  body = JSON.stringify({ surveyId: "watson-sak-pilot", answers: [] }),
  method = "POST",
  headers = {},
  url = "http://watson-sak/api/lumi/feedback",
}: {
  body?: string;
  method?: string;
  headers?: Record<string, string | undefined>;
  url?: string;
} = {}): Request {
  const sammenslatt: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: PROD_ORIGIN,
    "Sec-Fetch-Site": "same-origin",
    Authorization: "Bearer innkommende-token",
  };
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined) {
      delete sammenslatt[k];
    } else {
      sammenslatt[k] = v;
    }
  }
  return new Request(url, {
    method,
    headers: sammenslatt,
    body: method === "GET" ? undefined : body,
  });
}

function kallAction(request: Request): Promise<Response> {
  return action({
    request,
    params: {},
    context: {},
    unstable_pattern: "/api/lumi/feedback",
  } as unknown as ActionFunctionArgs);
}

describe("POST /api/lumi/feedback", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mockSkalBrukeMockdata = false;
    Object.assign(mockEnv, {
      ENVIRONMENT: "prod",
      LUMI_API_HOST: "http://lumi-api.team-esyfo",
      LUMI_AUDIENCE: "api://prod-gcp.team-esyfo.lumi-api/.default",
      LUMI_FEEDBACK_PATH: "/api/azure/v1/feedback",
      APP_ORIGINS: `https://watson-sak.ansatt.nav.no, ${PROD_ORIGIN}`,
    });
    mockHentOboTokenForApi.mockResolvedValue({
      ok: true,
      token: "lumi-obo-token",
      navIdent: "Z123456",
    });
    mockHentAlleFeatureFlagg.mockResolvedValue({ "watson-sak-lumi-undersokelse": true });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("avviser annen HTTP-metode enn POST med 405", async () => {
    const res = await kallAction(lagRequest({ method: "GET" }));
    expect(res.status).toBe(405);
  });

  it("avviser feil Content-Type med 415", async () => {
    const res = await kallAction(lagRequest({ headers: { "Content-Type": "text/plain" } }));
    expect(res.status).toBe(415);
  });

  it("avviser cross-site kall (Sec-Fetch-Site) med 403 og logger avvisningen", async () => {
    const res = await kallAction(lagRequest({ headers: { "Sec-Fetch-Site": "cross-site" } }));
    expect(res.status).toBe(403);
    expect(mockLoggerWarn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ hendelse: "lumi_csrf_avvist" }),
    );
  });

  it("avviser Origin som ikke står i APP_ORIGINS med 403", async () => {
    const res = await kallAction(
      lagRequest({ headers: { Origin: "https://ondsinnet.example.com" } }),
    );
    expect(res.status).toBe(403);
  });

  it("avviser kall uten Origin med 403", async () => {
    const res = await kallAction(lagRequest({ headers: { Origin: undefined } }));
    expect(res.status).toBe(403);
  });

  it("godtar alle origins i APP_ORIGINS uavhengig av intern request-URL", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    const res = await kallAction(
      lagRequest({ headers: { Origin: "https://watson-sak.ansatt.nav.no" } }),
    );
    expect(res.status).toBe(201);
  });

  it("avviser payload over 32 KB under strømlesing med 413", async () => {
    const storBody = JSON.stringify({ surveyId: "watson-sak-pilot", tekst: "a".repeat(33 * 1024) });
    const res = await kallAction(lagRequest({ body: storBody }));
    expect(res.status).toBe(413);
  });

  it("avviser ugyldig JSON med 400", async () => {
    const res = await kallAction(lagRequest({ body: "{ikke-json" }));
    expect(res.status).toBe(400);
  });

  it("avviser ukjent surveyId med 400", async () => {
    const res = await kallAction(lagRequest({ body: JSON.stringify({ surveyId: "ukjent" }) }));
    expect(res.status).toBe(400);
  });

  it("returnerer 401 når token mangler eller er ugyldig", async () => {
    mockHentOboTokenForApi.mockResolvedValue({ ok: false, grunn: "uautentisert" });
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(401);
  });

  it("returnerer 500 når OBO-tokenveksling feiler", async () => {
    mockHentOboTokenForApi.mockResolvedValue({ ok: false, grunn: "obo_feil" });
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(500);
  });

  it("avviser innsending med 403 når feature-flagget er av", async () => {
    mockHentAlleFeatureFlagg.mockResolvedValue({ "watson-sak-lumi-undersokelse": false });
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    const res = await kallAction(lagRequest());

    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockHentAlleFeatureFlagg).toHaveBeenCalledWith("Z123456");
  });

  it("avviser innsending med 403 når Unleash feiler", async () => {
    mockHentAlleFeatureFlagg.mockRejectedValue(new Error("Unleash nede"));
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(403);
  });

  it("videresender gyldig payload med OBO-token, gyldig Nav-Call-Id og redirect=error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"123"}', { status: 201 }));
    globalThis.fetch = fetchMock;
    const payload = JSON.stringify({ surveyId: "watson-sak-pilot", answers: [] });

    const res = await kallAction(
      lagRequest({ body: payload, headers: { "Nav-Call-Id": "abc-123" } }),
    );

    expect(res.status).toBe(201);
    expect(await res.text()).toBe("");
    expect(mockHentOboTokenForApi).toHaveBeenCalledWith(
      expect.any(Request),
      "api://prod-gcp.team-esyfo.lumi-api/.default",
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "http://lumi-api.team-esyfo/api/azure/v1/feedback",
      expect.objectContaining({
        method: "POST",
        body: payload,
        redirect: "error",
        headers: expect.objectContaining({
          Authorization: "Bearer lumi-obo-token",
          "Nav-Call-Id": "abc-123",
        }),
      }),
    );
  });

  it("erstatter ugyldig Nav-Call-Id fra klienten med en ny UUID", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));
    globalThis.fetch = fetchMock;

    await kallAction(lagRequest({ headers: { "Nav-Call-Id": "<script>" + "x".repeat(80) } }));

    const headere = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headere["Nav-Call-Id"]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("videresender 429 med Retry-After uten respons-body eller andre headere", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response("rate limit details", {
        status: 429,
        headers: { "Retry-After": "12", "X-Internal": "hemmelig" },
      }),
    );

    const res = await kallAction(lagRequest());

    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("12");
    expect(res.headers.get("X-Internal")).toBeNull();
    expect(await res.text()).toBe("");
  });

  it.each([401, 403, 404, 503])("mapper %s fra Lumi til generisk 502", async (status) => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("detaljer", { status }));

    const res = await kallAction(lagRequest());

    expect(res.status).toBe(502);
    expect(await res.text()).toBe("");
  });

  it("returnerer 504 ved timeout mot Lumi", async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new DOMException("Tidsavbrudd", "TimeoutError"));
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(504);
  });

  it("returnerer mock 201 lokalt uten LUMI_API_HOST og bruker request-URL som origin", async () => {
    mockSkalBrukeMockdata = true;
    Object.assign(mockEnv, {
      ENVIRONMENT: "local-mock",
      LUMI_API_HOST: undefined,
      APP_ORIGINS: undefined,
    });
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    const res = await kallAction(
      lagRequest({
        url: "http://localhost:5174/api/lumi/feedback",
        headers: { Origin: "http://localhost:5174" },
      }),
    );

    expect(res.status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockHentOboTokenForApi).not.toHaveBeenCalled();
  });
});
