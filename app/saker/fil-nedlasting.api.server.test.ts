import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastNedFil, lastNedFilSomPdf } from "./fil-og-mappe.api.server";

vi.mock("~/config/env.server", () => ({
  BACKEND_API_URL: "http://backend",
  env: { ENVIRONMENT: "test" },
}));

const filId = "00000000-0000-4000-8000-00000000f001";
const fetchMock = vi.fn();

function pdfSvar() {
  return new Response("%PDF-", {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="rapport.pdf"`,
    },
  });
}

describe("nedlasting av filer fra backend", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue(pdfSvar());
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("henter originalen inline uten nedlasting-parameter", async () => {
    const respons = await lastNedFil("token", "1", filId);

    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.pathname).toBe(`/api/v1/kontrollsaker/1/filer/${filId}`);
    expect(url.searchParams.has("nedlasting")).toBe(false);
    expect(respons.headers.get("Content-Disposition")).toBe(`inline; filename="rapport.pdf"`);
  });

  it("ber om og tvinger attachment for originalen når nedlasting er valgt", async () => {
    const respons = await lastNedFil("token", "1", filId, { tvingNedlasting: true });

    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.searchParams.get("nedlasting")).toBe("true");
    expect(respons.headers.get("Content-Disposition")).toBe(`attachment; filename="rapport.pdf"`);
  });

  it("henter PDF-versjonen fra /pdf og viser den inline", async () => {
    const respons = await lastNedFilSomPdf("token", "1", filId);

    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.pathname).toBe(`/api/v1/kontrollsaker/1/filer/${filId}/pdf`);
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({
      headers: { Authorization: "Bearer token" },
    });
    expect(respons.headers.get("Content-Disposition")).toBe(`inline; filename="rapport.pdf"`);
  });

  it("tvinger attachment for PDF-versjonen når nedlasting er valgt", async () => {
    const respons = await lastNedFilSomPdf("token", "1", filId, { tvingNedlasting: true });

    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.searchParams.get("nedlasting")).toBe("true");
    expect(respons.headers.get("Content-Disposition")).toBe(`attachment; filename="rapport.pdf"`);
    expect(respons.headers.get("Content-Security-Policy")).toBe("sandbox");
  });
});
