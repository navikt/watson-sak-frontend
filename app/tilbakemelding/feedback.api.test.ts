import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ActionFunctionArgs } from "react-router";

const mockGetToken = vi.fn();
const mockValidateAzureToken = vi.fn();
const mockRequestAzureOboToken = vi.fn();

vi.mock("@navikt/oasis", () => ({
  getToken: (...args: unknown[]) => mockGetToken(...args),
  validateAzureToken: (...args: unknown[]) => mockValidateAzureToken(...args),
  requestAzureOboToken: (...args: unknown[]) => mockRequestAzureOboToken(...args),
}));

const mockEnv: Record<string, string | undefined> = {
  ENVIRONMENT: "prod",
  LUMI_API_HOST: "http://lumi-api.team-esyfo",
  LUMI_AUDIENCE: "api://prod-gcp.team-esyfo.lumi-api/.default",
  LUMI_FEEDBACK_PATH: "/api/azure/v1/feedback",
};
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

function lagRequest({
  body = JSON.stringify({ surveyId: "watson-sak-pilot", answers: [] }),
  method = "POST",
  headers = {},
  url = "https://watson-sak.ansatt.nav.no/api/lumi/feedback",
}: {
  body?: string;
  method?: string;
  headers?: Record<string, string | undefined>;
  url?: string;
} = {}): Request {
  const standardHeadere: Record<string, string> = {
    "Content-Type": "application/json",
    Origin: "https://watson-sak.ansatt.nav.no",
    Host: "watson-sak.ansatt.nav.no",
    "Sec-Fetch-Site": "same-origin",
    Authorization: "Bearer innkommende-token",
  };
  const sammenslatt: Record<string, string> = { ...standardHeadere };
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
    mockEnv.ENVIRONMENT = "prod";
    mockEnv.LUMI_API_HOST = "http://lumi-api.team-esyfo";
    mockEnv.LUMI_AUDIENCE = "api://prod-gcp.team-esyfo.lumi-api/.default";
    mockEnv.LUMI_FEEDBACK_PATH = "/api/azure/v1/feedback";
    mockGetToken.mockReturnValue("innkommende-token");
    mockValidateAzureToken.mockResolvedValue({ ok: true });
    mockRequestAzureOboToken.mockResolvedValue({ ok: true, token: "lumi-obo-token" });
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

  it("avviser cross-site kall (Sec-Fetch-Site) med 403", async () => {
    const res = await kallAction(lagRequest({ headers: { "Sec-Fetch-Site": "cross-site" } }));
    expect(res.status).toBe(403);
  });

  it("avviser feil Origin-header med 403", async () => {
    const res = await kallAction(
      lagRequest({ headers: { Origin: "https://ondsinnet.example.com" } }),
    );
    expect(res.status).toBe(403);
  });

  it("avviser kall uten både Origin og Sec-Fetch-Site med 403", async () => {
    const res = await kallAction(
      lagRequest({ headers: { Origin: undefined, "Sec-Fetch-Site": undefined } }),
    );
    expect(res.status).toBe(403);
  });

  it("avviser payload over 32 KB under strømlesing med 413", async () => {
    const storBody = JSON.stringify({
      surveyId: "watson-sak-pilot",
      tekst: "a".repeat(33 * 1024),
    });
    const res = await kallAction(lagRequest({ body: storBody }));
    expect(res.status).toBe(413);
  });

  it("avviser ugyldig JSON med 400", async () => {
    const res = await kallAction(lagRequest({ body: "{ikke-json" }));
    expect(res.status).toBe(400);
  });

  it("avviser ukjent surveyId med 400", async () => {
    const res = await kallAction(
      lagRequest({ body: JSON.stringify({ surveyId: "ukjent-survey" }) }),
    );
    expect(res.status).toBe(400);
  });

  it("returnerer 401 når token mangler", async () => {
    mockGetToken.mockReturnValue(null);
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(401);
  });

  it("returnerer 401 når Azure-token er ugyldig", async () => {
    mockValidateAzureToken.mockResolvedValue({ ok: false, error: new Error("utløpt") });
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(401);
  });

  it("returnerer 500 når OBO-tokenveksling feiler", async () => {
    mockRequestAzureOboToken.mockResolvedValue({ ok: false, error: new Error("obo feil") });
    const res = await kallAction(lagRequest());
    expect(res.status).toBe(500);
  });

  it("videresender gyldig payload med OBO-token, Nav-Call-Id og redirect=error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"id":"123"}', { status: 201 }));
    globalThis.fetch = fetchMock;
    const payload = JSON.stringify({ surveyId: "watson-sak-pilot", answers: [] });

    const res = await kallAction(lagRequest({ body: payload }));

    expect(res.status).toBe(201);
    expect(await res.text()).toBe("");
    expect(fetchMock).toHaveBeenCalledWith(
      "http://lumi-api.team-esyfo/api/azure/v1/feedback",
      expect.objectContaining({
        method: "POST",
        body: payload,
        redirect: "error",
        headers: expect.objectContaining({
          Authorization: "Bearer lumi-obo-token",
          "Content-Type": "application/json",
          "Nav-Call-Id": expect.any(String),
        }),
      }),
    );
  });

  it("videresender Retry-After og 429 uten respons-body", async () => {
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

  it("mapper 5xx fra Lumi til generisk 502", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("stacktrace", { status: 503 }));

    const res = await kallAction(lagRequest());

    expect(res.status).toBe(502);
    expect(await res.text()).toBe("");
  });

  it("returnerer 504 ved timeout mot Lumi", async () => {
    const timeoutFeil = new DOMException("Tidsavbrudd", "TimeoutError");
    globalThis.fetch = vi.fn().mockRejectedValue(timeoutFeil);

    const res = await kallAction(lagRequest());

    expect(res.status).toBe(504);
  });

  it("returnerer mock 201 lokalt når mockmodus er aktiv uten LUMI_API_HOST", async () => {
    mockSkalBrukeMockdata = true;
    mockEnv.ENVIRONMENT = "local-mock";
    mockEnv.LUMI_API_HOST = undefined;
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock;

    const res = await kallAction(
      lagRequest({
        url: "http://localhost:5174/api/lumi/feedback",
        headers: { Origin: "http://localhost:5174", Host: "localhost:5174" },
      }),
    );

    expect(res.status).toBe(201);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
