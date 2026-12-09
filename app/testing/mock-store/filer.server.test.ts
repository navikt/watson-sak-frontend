import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { required } from "~/testing/required";
import {
  arkiverFil,
  hentFilerForSak,
  hentFilInnhold,
  hentPdfInnhold,
  leggTilFil,
  opprettArkivertFilFraDokument,
  omdøpFil,
  slettFil,
} from "./filer.server";
import { hentMockState, resetDefaultSession } from "./session.server";
import { tømFilInnholdslager } from "./fil-innhold.server";

const testRequest = new Request("http://localhost");
function state() {
  return hentMockState(testRequest);
}

const sakId = "1";

function lastOppPdf(navn: string) {
  return leggTilFil(
    state(),
    sakId,
    new File(["%PDF"], navn, { type: "application/pdf" }),
    "Ola Nordmann",
  );
}

describe("mock-store filer", () => {
  beforeEach(() => {
    resetDefaultSession();
    tømFilInnholdslager();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("markerer en fil som arkivert med saksbehandler og journalpost", () => {
    const fil = lastOppPdf("rapport.pdf");

    const arkivert = arkiverFil(state(), sakId, fil.id, "Z999999", "demo-1");

    expect(arkivert).toMatchObject({
      id: fil.id,
      arkivertAv: "Z999999",
      arkivertJournalpostId: "demo-1",
    });
    expect(arkivert?.arkivert).toEqual(expect.any(String));
    expect(hentFilerForSak(state(), sakId).find((f) => f.id === fil.id)?.arkivert).toEqual(
      expect.any(String),
    );
  });

  it("returnerer null når filen ikke finnes", () => {
    expect(arkiverFil(state(), sakId, "finnes-ikke", "Z999999", "demo-1")).toBeNull();
  });

  it("returnerer null når filen allerede er arkivert", () => {
    const fil = lastOppPdf("rapport.pdf");
    arkiverFil(state(), sakId, fil.id, "Z999999", "demo-1");

    expect(arkiverFil(state(), sakId, fil.id, "Z999999", "demo-2")).toBeNull();
  });

  it("oppretter en arkivert PDF-fil fra et dokument", () => {
    const fil = opprettArkivertFilFraDokument(
      state(),
      sakId,
      { id: "00000000-0000-4000-8000-000000000101", tittel: "Saksframlegg" },
      "Z999999",
      "demo-1",
    );

    expect(fil).toMatchObject({
      filnavn: "Saksframlegg.pdf",
      contentType: "application/pdf",
      arkivertAv: "Z999999",
      arkivertJournalpostId: "demo-1",
      arkivertFraDokumentId: "00000000-0000-4000-8000-000000000101",
    });
    expect(hentFilerForSak(state(), sakId).some((f) => f.id === fil.id)).toBe(true);
  });

  it("bruker «Uten tittel» som filnavn for dokumenter uten tittel", () => {
    const fil = opprettArkivertFilFraDokument(
      state(),
      sakId,
      { id: "00000000-0000-4000-8000-000000000102", tittel: "" },
      "Z999999",
      "demo-1",
    );

    expect(fil.filnavn).toBe("Uten tittel.pdf");
  });

  it("returnerer opplastet innhold igjen ved nedlasting", async () => {
    const fil = leggTilFil(
      state(),
      sakId,
      new File(["bildebytes"], "bilde.png", { type: "image/png" }),
      "Ola Nordmann",
    );

    const respons = await hentFilInnhold(state(), sakId, fil.id);

    expect(respons.headers.get("Content-Type")).toBe("image/png");
    expect(await respons.text()).toBe("bildebytes");
  });

  it("setter PDF-status ved opplasting etter filtype", () => {
    const dokument = leggTilFil(
      state(),
      sakId,
      new File(["dokument"], "rapport.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
      "Ola Nordmann",
    );
    const pdf = lastOppPdf("rapport.pdf");

    expect(dokument.pdfStatus).toBe("VENTER");
    expect(pdf.pdfStatus).toBe("IKKE_AKTUELL");
  });

  it("fullfører PDF-konvertering etter tre sekunder", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-07T10:00:00Z"));
    const dokument = leggTilFil(
      state(),
      sakId,
      new File(["dokument"], "rapport.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
      "Ola Nordmann",
    );

    expect(hentFilerForSak(state(), sakId).find((fil) => fil.id === dokument.id)?.pdfStatus).toBe(
      "VENTER",
    );
    vi.advanceTimersByTime(2_999);
    expect(hentFilerForSak(state(), sakId).find((fil) => fil.id === dokument.id)?.pdfStatus).toBe(
      "VENTER",
    );
    vi.advanceTimersByTime(1);
    expect(hentFilerForSak(state(), sakId).find((fil) => fil.id === dokument.id)?.pdfStatus).toBe(
      "KLAR",
    );

    resetDefaultSession();
    expect(hentFilerForSak(state(), sakId).some((fil) => fil.id === dokument.id)).toBe(false);
  });

  it("returnerer en PDF og markerer nylig generert innhold som klart", async () => {
    const fil = required(
      hentFilerForSak(state(), sakId).find((kandidat) => kandidat.pdfStatus === "IKKE_GENERERT"),
    );

    const respons = hentPdfInnhold(state(), sakId, fil.id);

    expect(respons.status).toBe(200);
    expect(respons.headers.get("Content-Type")).toBe("application/pdf");
    expect(respons.headers.get("Content-Disposition")).toContain("inline;");
    expect(await respons.text()).toContain("%PDF-1.4");
    expect(fil.pdfStatus).toBe("KLAR");

    resetDefaultSession();
    expect(
      required(hentFilerForSak(state(), sakId).find((kandidat) => kandidat.id === fil.id))
        .pdfStatus,
    ).toBe("IKKE_GENERERT");
  });

  it("gir en placeholder for seedede bilder uten innhold", async () => {
    const seedetBilde = required(
      hentFilerForSak(state(), sakId).find((f) => f.contentType === "image/png"),
    );

    const respons = await hentFilInnhold(state(), sakId, seedetBilde.id);

    expect(respons.headers.get("Content-Type")).toBe("image/png");
    const png = new Uint8Array(await respons.arrayBuffer());
    expect(Array.from(png.slice(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);

    const lesUInt32 = (offset: number) =>
      ((png[offset] << 24) | (png[offset + 1] << 16) | (png[offset + 2] << 8) | png[offset + 3]) >>>
      0;
    const crc32 = (bytes: Uint8Array) => {
      let crc = 0xffffffff;
      for (const byte of bytes) {
        crc ^= byte;
        for (let bit = 0; bit < 8; bit++) {
          crc = (crc >>> 1) ^ ((crc & 1) === 1 ? 0xedb88320 : 0);
        }
      }
      return (crc ^ 0xffffffff) >>> 0;
    };

    let offset = 8;
    let chunkCount = 0;
    while (offset < png.length) {
      const lengde = lesUInt32(offset);
      const typeOgData = png.slice(offset + 4, offset + 8 + lengde);
      expect(crc32(typeOgData)).toBe(lesUInt32(offset + 8 + lengde));
      if (chunkCount === 0) {
        expect(String.fromCharCode(...typeOgData.slice(0, 4))).toBe("IHDR");
        expect(lesUInt32(offset + 8)).toBe(1);
        expect(lesUInt32(offset + 12)).toBe(1);
      }
      offset += 12 + lengde;
      chunkCount++;
    }
    expect(offset).toBe(png.length);
    expect(chunkCount).toBeGreaterThan(0);
  });

  it("lagrer ikke innholdet for filer over størrelsesgrensen", async () => {
    const stor = new File([new Uint8Array(13 * 1024 * 1024)], "stor.png", {
      type: "image/png",
    });
    const fil = leggTilFil(state(), sakId, stor, "Ola Nordmann");

    const respons = await hentFilInnhold(state(), sakId, fil.id);

    expect(respons.headers.get("Content-Type")).toBe("image/png");
  });

  it("fjerner innholdet når filen slettes", async () => {
    const fil = leggTilFil(
      state(),
      sakId,
      new File(["bildebytes"], "bilde.png", { type: "image/png" }),
      "Ola Nordmann",
    );
    slettFil(state(), sakId, fil.id);

    const respons = await hentFilInnhold(state(), sakId, fil.id);

    expect(await respons.text()).not.toBe("bildebytes");
  });

  it("endrer navn og bevarer filendelsen", () => {
    const fil = lastOppPdf("gammelt.navn.pdf");

    const omdøpt = omdøpFil(state(), sakId, fil.id, "  nytt navn  ");

    expect(omdøpt?.filnavn).toBe("nytt navn.pdf");
  });

  it("endrer ikke seed-data som brukes av en ny mock-sesjon", () => {
    const seedetFil = required(hentFilerForSak(state(), sakId)[0]);
    const opprinneligNavn = seedetFil.filnavn;
    omdøpFil(state(), sakId, seedetFil.id, "nytt navn");

    resetDefaultSession();

    expect(required(hentFilerForSak(state(), sakId)[0]).filnavn).toBe(opprinneligNavn);
  });

  it("arkiverer ikke seed-data som brukes av en ny mock-sesjon", () => {
    const seedetFil = required(hentFilerForSak(state(), sakId)[0]);
    arkiverFil(state(), sakId, seedetFil.id, "Z999999", "demo-1");

    resetDefaultSession();

    expect(required(hentFilerForSak(state(), sakId)[0]).arkivert).toBeUndefined();
  });
});
