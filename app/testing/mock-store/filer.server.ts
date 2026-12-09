import type { FilResponse } from "~/saker/filer/typer";
import { medNyttFilnavn } from "~/saker/filer/filnavn-utils";
import type { MockState } from "./session.server";
import { hentLagretFilInnhold, lagreFilInnhold, slettFilInnhold } from "./fil-innhold.server";

const DOCX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const filSeeds: { sakId: string; filer: FilResponse[] }[] = [
  {
    sakId: "1",
    filer: [
      {
        id: "00000000-0000-4000-8000-00000000f101",
        filnavn: "anmeldelse.pdf",
        storrelse: 204800,
        contentType: "application/pdf",
        opprettetAv: "Ola Nordmann",
        opprettet: "2026-02-15T10:30:00Z",
        pdfStatus: "IKKE_AKTUELL",
        bruktIDokumenter: [],
      },
      {
        id: "00000000-0000-4000-8000-00000000f102",
        filnavn: "screenshot-nettbank.png",
        storrelse: 512000,
        contentType: "image/png",
        opprettetAv: "Kari Hansen",
        opprettet: "2026-03-01T14:15:00Z",
        pdfStatus: "IKKE_AKTUELL",
        bruktIDokumenter: [],
        mappe: "Dokumentasjon fra banken",
      },
      {
        id: "00000000-0000-4000-8000-00000000f103",
        filnavn: "kontrollrapport.docx",
        storrelse: 128000,
        contentType: DOCX_CONTENT_TYPE,
        opprettetAv: "Ola Nordmann",
        opprettet: "2026-03-02T10:15:00Z",
        pdfStatus: "KLAR",
        bruktIDokumenter: [],
      },
      {
        id: "00000000-0000-4000-8000-00000000f104",
        filnavn: "transaksjoner.xlsx",
        storrelse: 86000,
        contentType: XLSX_CONTENT_TYPE,
        opprettetAv: "Kari Hansen",
        opprettet: "2026-03-03T08:30:00Z",
        pdfStatus: "KLAR",
        bruktIDokumenter: [],
      },
      {
        id: "00000000-0000-4000-8000-00000000f105",
        filnavn: "utdrag.docx",
        storrelse: 72000,
        contentType: DOCX_CONTENT_TYPE,
        opprettetAv: "Ola Nordmann",
        opprettet: "2026-03-04T11:00:00Z",
        pdfStatus: "VENTER",
        bruktIDokumenter: [],
      },
      {
        id: "00000000-0000-4000-8000-00000000f106",
        filnavn: "regneark.xlsx",
        storrelse: 99000,
        contentType: XLSX_CONTENT_TYPE,
        opprettetAv: "Kari Hansen",
        opprettet: "2026-03-05T13:45:00Z",
        pdfStatus: "FEILET",
        bruktIDokumenter: [],
      },
      {
        id: "00000000-0000-4000-8000-00000000f107",
        filnavn: "vedlegg.docx",
        storrelse: 54000,
        contentType: DOCX_CONTENT_TYPE,
        opprettetAv: "Ola Nordmann",
        opprettet: "2026-03-06T09:10:00Z",
        pdfStatus: "IKKE_GENERERT",
        bruktIDokumenter: [],
      },
    ],
  },
  {
    sakId: "201",
    filer: [
      {
        id: "00000000-0000-4000-8000-00000000f201",
        filnavn: "kontoutskrift-januar.pdf",
        storrelse: 153600,
        contentType: "application/pdf",
        opprettetAv: "Ola Nordmann",
        opprettet: "2026-03-10T09:00:00Z",
        pdfStatus: "IKKE_AKTUELL",
        bruktIDokumenter: [],
        mappe: "Dokumentasjon fra banken",
      },
    ],
  },
];

function initialiserFilerForSak(state: MockState, sakId: string): FilResponse[] {
  if (!state.filer.has(sakId)) {
    const seed = filSeeds.find((s) => s.sakId === sakId);
    state.filer.set(sakId, seed ? structuredClone(seed.filer) : []);
  }
  return state.filer.get(sakId) ?? [];
}

export function hentFilerForSak(state: MockState, sakId: string): FilResponse[] {
  return initialiserFilerForSak(state, sakId);
}

export function leggTilFil(
  state: MockState,
  sakId: string,
  fil: File,
  opprettetAv: string,
): FilResponse {
  const liste = initialiserFilerForSak(state, sakId);
  const nyFil: FilResponse = {
    id: crypto.randomUUID(),
    filnavn: fil.name,
    storrelse: fil.size,
    contentType: fil.type || "application/octet-stream",
    opprettetAv,
    opprettet: new Date().toISOString(),
    pdfStatus: harPdfKonvertering(fil) ? "VENTER" : "IKKE_AKTUELL",
    bruktIDokumenter: [],
  };
  liste.unshift(nyFil);
  lagreFilInnhold(nyFil.id, fil);
  return nyFil;
}

/**
 * Markerer en opplastet fil som arkivert i en journalpost. Speiler backend, der filen flagges
 * som arkivert etter at journalposten er opprettet — den forsvinner da fra «Opplastede filer»
 * og vises i «Arkivert» i stedet.
 *
 * Returnerer `null` hvis filen ikke finnes eller allerede er arkivert (backend svarer 409).
 */
export function arkiverFil(
  state: MockState,
  sakId: string,
  filId: string,
  arkivertAv: string,
  journalpostId: string,
): FilResponse | null {
  const liste = initialiserFilerForSak(state, sakId);
  const indeks = liste.findIndex((fil) => fil.id === filId);
  const fil = liste[indeks];
  if (!fil || fil.arkivert) return null;

  const arkivertFil = {
    ...fil,
    arkivert: new Date().toISOString(),
    arkivertAv,
    arkivertJournalpostId: journalpostId,
  };
  liste[indeks] = arkivertFil;
  if (fil.contentType === DOCX_CONTENT_TYPE) {
    liste.unshift({
      ...arkivertFil,
      id: crypto.randomUUID(),
      filnavn: `${fil.filnavn.replace(/\.[^.]*$/, "")}.pdf`,
      contentType: "application/pdf",
      opprettetAv: arkivertAv,
      opprettet: arkivertFil.arkivert,
      pdfStatus: "IKKE_AKTUELL",
      bruktIDokumenter: [],
      arkivertFraFilId: fil.id,
      mappe: null,
    });
  }
  return arkivertFil;
}

function harPdfKonvertering(fil: File): boolean {
  return (
    fil.type === DOCX_CONTENT_TYPE ||
    fil.type === XLSX_CONTENT_TYPE ||
    /\.(docx|xlsx)$/i.test(fil.name)
  );
}

/**
 * Speiler backend sin konvertering av et Watson Sak-dokument til en arkivert PDF-fil.
 * Backend laster den genererte PDF-en opp som en egen fil med `arkivertFraDokumentId` satt,
 * slik at det arkiverte dokumentet vises som en nedlastbar fil i «Arkivert»-seksjonen.
 */
export function opprettArkivertFilFraDokument(
  state: MockState,
  sakId: string,
  dokument: { id: string; tittel: string },
  arkivertAv: string,
  journalpostId: string,
): FilResponse {
  const liste = initialiserFilerForSak(state, sakId);
  const nå = new Date().toISOString();
  const nyFil: FilResponse = {
    id: crypto.randomUUID(),
    filnavn: `${dokument.tittel || "Uten tittel"}.pdf`,
    storrelse: 48000,
    contentType: "application/pdf",
    opprettetAv: arkivertAv,
    opprettet: nå,
    pdfStatus: "IKKE_AKTUELL",
    bruktIDokumenter: [],
    arkivert: nå,
    arkivertAv,
    arkivertJournalpostId: journalpostId,
    arkivertFraDokumentId: dokument.id,
  };
  liste.unshift(nyFil);
  return nyFil;
}

export async function hentFilInnhold(
  state: MockState,
  sakId: string,
  filId: string,
): Promise<Response> {
  const liste = initialiserFilerForSak(state, sakId);
  const fil = liste.find((f) => f.id === filId);
  const filnavn = sanitiserFilnavn(fil?.filnavn ?? `fil-${filId}`);
  const contentType = fil?.contentType ?? "application/octet-stream";

  const innhold = hentLagretFilInnhold(filId);
  if (innhold) {
    return new Response(new Uint8Array(await innhold.arrayBuffer()), {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${filnavn}"`,
      },
    });
  }

  // Seedede filer har ikke reelt innhold. For bilder gir vi en placeholder slik at
  // forhåndsvisning og dokumenteditor viser noe fremfor et ødelagt bilde.
  if (contentType.startsWith("image/")) {
    return new Response(lagPlaceholderBilde(fil?.filnavn ?? "Bilde"), {
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Disposition": `inline; filename="${filnavn}"`,
      },
    });
  }

  return new Response(new Uint8Array([37, 80, 68, 70]), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${filnavn}"`,
    },
  });
}

export function hentPdfInnhold(state: MockState, sakId: string, filId: string): Response {
  const fil = initialiserFilerForSak(state, sakId).find((kandidat) => kandidat.id === filId);
  if (!fil) return new Response(null, { status: 404 });
  if (fil.pdfStatus === "IKKE_GENERERT") fil.pdfStatus = "KLAR";
  if (fil.pdfStatus !== "KLAR") return new Response(null, { status: 409 });

  const filnavn = sanitiserFilnavn(`${fil.filnavn.replace(/\.[^.]*$/, "")}.pdf`);
  return new Response(lagPdfForhåndsvisning().buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${filnavn}"`,
    },
  });
}

function lagPdfForhåndsvisning(): Uint8Array {
  const header = "%PDF-1.4\n";
  const objekter = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length 42 >>\nstream\nBT /F1 14 Tf 40 80 Td (PDF preview) Tj ET\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  const offsets: number[] = [];
  let offset = header.length;
  const body = objekter
    .map((objekt, indeks) => {
      const blokk = `${indeks + 1} 0 obj\n${objekt}\nendobj\n`;
      offsets.push(offset);
      offset += blokk.length;
      return blokk;
    })
    .join("");
  const xref = [
    `xref\n0 ${objekter.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.map((start) => `${String(start).padStart(10, "0")} 00000 n `),
  ].join("\n");
  return new TextEncoder().encode(
    `${header}${body}${xref}\ntrailer\n<< /Size ${objekter.length + 1} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF`,
  );
}

function lagPlaceholderBilde(tekst: string): string {
  const escapet = tekst.replace(/[<>&"]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360" role="img" aria-label="${escapet}"><rect width="640" height="360" fill="#e6f0ff"/><rect x="8" y="8" width="624" height="344" fill="none" stroke="#0067c5" stroke-width="4" stroke-dasharray="12 8"/><text x="320" y="170" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#0067c5">Demobilde</text><text x="320" y="210" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#4a5a70">${escapet}</text></svg>`;
}

function sanitiserFilnavn(filnavn: string): string {
  return filnavn.replace(/["\\]/g, "_").replace(/[\r\n]/g, "");
}

export function slettFil(state: MockState, sakId: string, filId: string): FilResponse | null {
  const liste = initialiserFilerForSak(state, sakId);
  const indeks = liste.findIndex((f) => f.id === filId);
  if (indeks === -1) return null;
  const [slettetFil] = liste.splice(indeks, 1);
  slettFilInnhold(filId);
  return slettetFil;
}

export function omdøpFil(
  state: MockState,
  sakId: string,
  filId: string,
  nyttNavn: string,
): FilResponse | null {
  const liste = initialiserFilerForSak(state, sakId);
  const indeks = liste.findIndex((kandidat) => kandidat.id === filId);
  const fil = liste[indeks];
  if (!fil || fil.arkivert) return null;
  const omdøptFil = { ...fil, filnavn: medNyttFilnavn(fil.filnavn, nyttNavn) };
  liste[indeks] = omdøptFil;
  return omdøptFil;
}
