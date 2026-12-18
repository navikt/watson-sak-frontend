import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSaksreferanse } from "~/saker/id";
import type { KontrollsakSaksbehandler, KontrollsakSteg } from "~/saker/types.backend";
import { hentFordelingssaker } from "~/testing/mock-store/alle-saker.server";
import { mockKodeverk } from "~/testing/mock-store/kodeverk.server";
import { hentDokument, opprettDokument } from "~/testing/mock-store/dokumenter.server";
import { hentMockState, resetDefaultSession } from "~/testing/mock-store/session.server";
import type { Route } from "./+types/DokumentSide.route";
import { action, loader } from "./DokumentSide.server";

vi.mock("~/config/env.server", () => ({
  skalBrukeMockdata: true,
  env: { ENVIRONMENT: "local-mock" },
}));

vi.mock("~/auth/innlogget-bruker.server", () => ({
  hentInnloggetBruker: async () => ({
    navIdent: "Z999999",
    name: "Test Saksbehandler",
    preferredUsername: "test@nav.no",
    enhet: "4812",
  }),
}));

const testRequest = new Request("http://localhost");
function state() {
  return hentMockState(testRequest);
}

const eierMeg: KontrollsakSaksbehandler = {
  navIdent: "Z999999",
  navn: "Test Saksbehandler",
  enhet: "4812",
};
const annenSaksbehandler: KontrollsakSaksbehandler = {
  navIdent: "Z123456",
  navn: "Kari Nordmann",
  enhet: "4812",
};

function settOppSak(opts: {
  eier: KontrollsakSaksbehandler | null;
  deltMed: KontrollsakSaksbehandler[];
  steg: KontrollsakSteg;
}) {
  const sak = hentFordelingssaker(state())[0];
  sak.saksbehandlere.eier = opts.eier;
  sak.saksbehandlere.deltMed = opts.deltMed;
  sak.steg = opts.steg;

  const ref = getSaksreferanse(sak.id);
  const { id: docId } = opprettDokument(state(), String(sak.id), "Test Saksbehandler");
  return { sak, ref, docId };
}

function putRequest(kropp: unknown) {
  return new Request("http://localhost", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(kropp),
  });
}

const enkeltInnhold = [{ type: "p", children: [{ text: "Hei" }] }];

describe("DokumentSide loader", () => {
  beforeEach(() => {
    resetDefaultSession();
  });

  it("gir eier på aktiv sak full redigeringstilgang", async () => {
    const { sak, ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });
    // Enheten settes eksplisitt så testen ikke avhenger av enheten i mockdataene.
    sak.enhet = "gu301n";

    const resultat = await loader({
      request: testRequest,
      params: { sakId: ref, docId },
    } as Route.LoaderArgs);

    expect(resultat.dokument.id).toBe(docId);
    expect(resultat.kanRedigere).toBe(true);
    expect(resultat.kanEndreMapper).toBe(true);
    // Dokumentlista følger med slik at «Se andre dokumenter»-skuffen kan gjenbruke treet.
    expect(resultat.dokumenter.some((node) => node.id === docId)).toBe(true);
    expect(resultat.variabelVerdier).toEqual({
      navn: sak.personNavn,
      fødselsnummer: sak.personIdent,
      saksnummer: `Sak ${sak.id}`,
      saksbehandler: "Test Saksbehandler",
      avdeling: "vest",
    });
  });

  it("bruker enheten registrert på saken, ikke saksbehandlerens egen enhet, som «avdeling»", async () => {
    const { sak, ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });
    // Saken er overført til en annen enhet enn saksbehandlerens (4812).
    sak.enhet = "hu424t";

    const resultat = await loader({
      request: testRequest,
      params: { sakId: ref, docId },
    } as Route.LoaderArgs);

    expect(resultat.variabelVerdier.avdeling).toBe("nord");
  });

  it.each(mockKodeverk.enheter)(
    "gir «avdeling» som hovedavdelingen med små bokstaver for $beskrivelse",
    async ({ kode, beskrivelse }) => {
      const { sak, ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });
      sak.enhet = kode;

      const resultat = await loader({
        request: testRequest,
        params: { sakId: ref, docId },
      } as Route.LoaderArgs);

      expect(resultat.variabelVerdier.avdeling).toBe(beskrivelse.toLowerCase());
      expect(resultat.variabelVerdier.avdeling).not.toMatch(/kontroll|\d/i);
    },
  );

  it("gir delt-med skrivetilgang på aktiv sak", async () => {
    const { ref, docId } = settOppSak({
      eier: annenSaksbehandler,
      deltMed: [eierMeg],
      steg: "UTREDES",
    });

    const resultat = await loader({
      request: testRequest,
      params: { sakId: ref, docId },
    } as Route.LoaderArgs);

    expect(resultat.kanRedigere).toBe(true);
  });

  it("gir kun lesetilgang når saken er avsluttet", async () => {
    const { ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "AVSLUTTET" });

    const resultat = await loader({
      request: testRequest,
      params: { sakId: ref, docId },
    } as Route.LoaderArgs);

    expect(resultat.dokument.id).toBe(docId);
    expect(resultat.kanRedigere).toBe(false);
    expect(resultat.kanEndreMapper).toBe(false);
  });

  it("gir kun lesetilgang når saken har steg Opprettet", async () => {
    const { ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "OPPRETTET" });

    const resultat = await loader({
      request: testRequest,
      params: { sakId: ref, docId },
    } as Route.LoaderArgs);

    expect(resultat.dokument.id).toBe(docId);
    expect(resultat.kanRedigere).toBe(false);
  });

  it("avviser bruker uten tilgang med 403", async () => {
    const { ref, docId } = settOppSak({
      eier: annenSaksbehandler,
      deltMed: [],
      steg: "UTREDES",
    });

    await expect(
      loader({ request: testRequest, params: { sakId: ref, docId } } as Route.LoaderArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("svarer 404 når dokumentet ikke finnes", async () => {
    const { ref } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    await expect(
      loader({
        request: testRequest,
        params: { sakId: ref, docId: "finnes-ikke" },
      } as Route.LoaderArgs),
    ).rejects.toMatchObject({ init: { status: 404 } });
  });
});

describe("DokumentSide action", () => {
  beforeEach(() => {
    resetDefaultSession();
  });

  it("lagrer tittel og innhold ved PUT", async () => {
    const { sak, ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    const resultat = await action({
      request: putRequest({ tittel: "Oppdatert tittel", innhold: enkeltInnhold }),
      params: { sakId: ref, docId },
    } as Route.ActionArgs);

    expect(resultat).toMatchObject({ ok: true, tittel: "Oppdatert tittel" });

    const lagret = hentDokument(state(), String(sak.id), docId);
    expect(lagret?.tittel).toBe("Oppdatert tittel");
    expect(lagret?.innhold).toEqual(enkeltInnhold);
  });

  it("normaliserer tom tittel til 'Uten tittel'", async () => {
    const { sak, ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    await action({
      request: putRequest({ tittel: "   ", innhold: enkeltInnhold }),
      params: { sakId: ref, docId },
    } as Route.ActionArgs);

    expect(hentDokument(state(), String(sak.id), docId)?.tittel).toBe("Uten tittel");
  });

  it("avviser redigering på avsluttet sak med 403", async () => {
    const { ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "AVSLUTTET" });

    await expect(
      action({
        request: putRequest({ tittel: "Forsøk", innhold: enkeltInnhold }),
        params: { sakId: ref, docId },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("avviser redigering når saken har steg Opprettet", async () => {
    const { ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "OPPRETTET" });

    await expect(
      action({
        request: putRequest({ tittel: "Forsøk", innhold: enkeltInnhold }),
        params: { sakId: ref, docId },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 403 } });
  });

  it("avviser ikke-PUT-metoder med 405", async () => {
    const { ref, docId } = settOppSak({ eier: eierMeg, deltMed: [], steg: "UTREDES" });

    await expect(
      action({
        request: new Request("http://localhost", { method: "DELETE" }),
        params: { sakId: ref, docId },
      } as Route.ActionArgs),
    ).rejects.toMatchObject({ init: { status: 405 } });
  });
});
