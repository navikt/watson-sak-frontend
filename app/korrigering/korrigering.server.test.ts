import { beforeEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({ skalBrukeMockdata: false, korrigeringFlagg: true }));
const getBackendOboTokenMock = vi.hoisted(() => vi.fn().mockResolvedValue("token-123"));
const hentInnloggetBrukerMock = vi.hoisted(() => vi.fn());
const api = vi.hoisted(() => ({
  hentKorrigeringsgrunnlag: vi.fn(),
  forhandsvisKorrigering: vi.fn(),
  korriger: vi.fn(),
}));

vi.mock("~/auth/access-token", () => ({ getBackendOboToken: getBackendOboTokenMock }));
vi.mock("~/auth/innlogget-bruker.server", () => ({ hentInnloggetBruker: hentInnloggetBrukerMock }));
vi.mock("~/config/env.server", () => ({
  env: { ENVIRONMENT: "dev" },
  get skalBrukeMockdata() {
    return testState.skalBrukeMockdata;
  },
}));
vi.mock("~/feature-toggling/utils.server", () => ({
  hentAlleFeatureFlagg: vi.fn(async () => ({
    "watson-sak-korrigering": testState.korrigeringFlagg,
  })),
}));
vi.mock("./api.server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api.server")>()),
  ...api,
}));

const grunnlag = {
  sakId: 42,
  steg: "STRAFFERETTSLIG_VURDERING",
  status: "AKTIV",
  versjon: 3,
  muligeMalsteg: ["UTREDNING", "FORVALTNING"],
  sperre: null,
};

function skjemapost(felter: Record<string, string>) {
  return new Request("http://localhost/admin/korrigering", {
    method: "POST",
    body: new URLSearchParams(felter),
  });
}

const gyldigSkjema = {
  sakId: "42",
  versjon: "3",
  tilSteg: "FORVALTNING",
  begrunnelse: " Flyttet ved en feil ",
  referanse: "Porten 1",
  meldtAvNavIdent: "z123456",
};

describe("korrigering loader og action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    testState.skalBrukeMockdata = false;
    testState.korrigeringFlagg = true;
    hentInnloggetBrukerMock.mockResolvedValue({ navIdent: "Z999999", kanKorrigere: true });
  });

  it("gir 403 til brukere som ikke er med i Holmes-gruppen", async () => {
    hentInnloggetBrukerMock.mockResolvedValue({ navIdent: "Z999999", kanKorrigere: false });
    const { loader } = await import("./korrigering.server");

    await expect(
      loader({ request: new Request("http://localhost/admin/korrigering") } as never),
    ).rejects.toMatchObject({ init: { status: 403 } });
    expect(api.hentKorrigeringsgrunnlag).not.toHaveBeenCalled();
  });

  it("gir 404 når feature-flagget er av, også for Holmes-gruppen", async () => {
    testState.korrigeringFlagg = false;
    const { loader, action } = await import("./korrigering.server");

    await expect(
      loader({ request: new Request("http://localhost/admin/korrigering?sakId=42") } as never),
    ).rejects.toMatchObject({ init: { status: 404 } });
    await expect(
      action({ request: skjemapost({ ...gyldigSkjema, handling: "korriger" }) } as never),
    ).rejects.toMatchObject({ init: { status: 404 } });
    expect(api.hentKorrigeringsgrunnlag).not.toHaveBeenCalled();
    expect(api.korriger).not.toHaveBeenCalled();
  });

  it("henter grunnlaget for saks-ID-en i adressen", async () => {
    api.hentKorrigeringsgrunnlag.mockResolvedValue(grunnlag);
    const { loader } = await import("./korrigering.server");

    const resultat = await loader({
      request: new Request("http://localhost/admin/korrigering?sakId=42"),
    } as never);

    expect(api.hentKorrigeringsgrunnlag).toHaveBeenCalledWith("token-123", 42);
    expect(resultat).toEqual({ sakId: "42", grunnlag, feil: null, feilId: null });
  });

  it("viser feil-ID i stedet for feilsiden ved teknisk feil", async () => {
    api.hentKorrigeringsgrunnlag.mockRejectedValue(new Error("nettverksfeil"));
    const { loader } = await import("./korrigering.server");

    const resultat = await loader({
      request: new Request("http://localhost/admin/korrigering?sakId=42"),
    } as never);

    expect(resultat.grunnlag).toBeNull();
    expect(resultat.feilId).toMatch(/^[0-9a-f]{8}$/);
  });

  it("avviser saks-ID med annet enn siffer uten å kalle backend", async () => {
    const { loader } = await import("./korrigering.server");

    const resultat = await loader({
      request: new Request("http://localhost/admin/korrigering?sakId=12345678901a"),
    } as never);

    expect(resultat.feil).toBe("Saks-ID-en kan bare inneholde siffer.");
    expect(api.hentKorrigeringsgrunnlag).not.toHaveBeenCalled();
  });

  it("validerer skjemaet før backend kalles", async () => {
    const { action } = await import("./korrigering.server");

    const resultat = await action({
      request: skjemapost({
        ...gyldigSkjema,
        handling: "korriger",
        begrunnelse: " ",
        meldtAvNavIdent: "123",
      }),
    } as never);

    expect(resultat).toEqual({
      type: "valideringsfeil",
      feil: {
        begrunnelse: "Du må skrive en begrunnelse",
        meldtAvNavIdent: "NAV-identen må være en bokstav og seks siffer, for eksempel Z123456",
      },
    });
    expect(api.korriger).not.toHaveBeenCalled();
  });

  it("sender trimmet skjema og NAV-ident med store bokstaver ved korrigering", async () => {
    api.korriger.mockResolvedValue({ sakId: 42 });
    const { action } = await import("./korrigering.server");

    const resultat = await action({
      request: skjemapost({ ...gyldigSkjema, handling: "korriger" }),
    } as never);

    expect(api.korriger).toHaveBeenCalledWith("token-123", {
      sakId: 42,
      versjon: 3,
      tilSteg: "FORVALTNING",
      begrunnelse: "Flyttet ved en feil",
      referanse: "Porten 1",
      meldtAvNavIdent: "Z123456",
    });
    expect(resultat).toEqual({ type: "korrigert", korrigering: { sakId: 42 } });
  });

  it("viser avvisningen fra backend som feilmelding", async () => {
    api.forhandsvisKorrigering.mockResolvedValue({
      avvist: true,
      melding: "Ressursen er endret av en annen bruker. Last inn på nytt og prøv igjen.",
    });
    const { action } = await import("./korrigering.server");

    const resultat = await action({
      request: skjemapost({ ...gyldigSkjema, handling: "forhandsvis" }),
    } as never);

    expect(resultat).toEqual({
      type: "feil",
      melding: "Ressursen er endret av en annen bruker. Last inn på nytt og prøv igjen.",
    });
  });

  it("korrigerer mocksaken etter historikken i mock-storen uten å kalle backend", async () => {
    testState.skalBrukeMockdata = true;
    const { loader, action } = await import("./korrigering.server");
    const { hentAlleSaker } = await import("~/saker/mock-alle-saker.server");
    const { hentHistorikk } = await import("~/saker/historikk/mock-data.server");
    const request = new Request("http://localhost/admin/korrigering");
    const sak = hentAlleSaker(request).find((s) => s.steg === "STRAFFERETTSLIG_VURDERING");
    if (!sak) throw new Error("Mockdataene mangler en sak i strafferettslig vurdering");

    const før = await loader({
      request: new Request(`http://localhost/admin/korrigering?sakId=${sak.id}`),
    } as never);
    expect(før.grunnlag?.muligeMalsteg).toEqual(["UTREDNING"]);

    const resultat = await action({
      request: skjemapost({
        ...gyldigSkjema,
        sakId: String(sak.id),
        versjon: String(før.grunnlag?.versjon),
        tilSteg: "UTREDNING",
        handling: "korriger",
      }),
    } as never);

    expect(resultat).toMatchObject({
      type: "korrigert",
      korrigering: { fraSteg: "STRAFFERETTSLIG_VURDERING", tilSteg: "UTREDNING" },
    });
    expect(sak.steg).toBe("UTREDNING");
    expect(sak.resultat?.utredning ?? null).toBeNull();

    const historikk = hentHistorikk(request, sak.id);
    const korrigering = historikk.find((h) => h.hendelsesType === "SAK_STEG_KORRIGERT");
    expect(korrigering).toMatchObject({
      korrigertFraSteg: "STRAFFERETTSLIG_VURDERING",
      steg: "UTREDNING",
      korrigeringBegrunnelse: "Flyttet ved en feil",
      berortSaksbehandlerNavn: "Z123456",
    });
    expect(resultat).toMatchObject({
      korrigering: { korrigeringHendelseId: korrigering?.hendelseId },
    });
    expect(historikk.filter((h) => h.korrigert).map((h) => h.steg)).toContain(
      "STRAFFERETTSLIG_VURDERING",
    );
    expect(getBackendOboTokenMock).not.toHaveBeenCalled();
  });

  it("avviser utdatert versjon i mockmodus", async () => {
    testState.skalBrukeMockdata = true;
    const { loader, action } = await import("./korrigering.server");
    const grunnlag = (
      await loader({
        request: new Request("http://localhost/admin/korrigering?sakId=1025"),
      } as never)
    ).grunnlag;
    if (!grunnlag) throw new Error("Mockdataene mangler sak 1025");

    const resultat = await action({
      request: skjemapost({
        ...gyldigSkjema,
        sakId: "1025",
        versjon: String(grunnlag.versjon + 1),
        tilSteg: "UTREDNING",
        handling: "forhandsvis",
      }),
    } as never);

    expect(resultat).toEqual({
      type: "feil",
      melding: "Ressursen er endret av en annen bruker. Last inn på nytt og prøv igjen.",
    });
  });

  it("nullstiller vedtatt beløp i mockmodus også når saken ikke har vært i forvaltning", async () => {
    testState.skalBrukeMockdata = true;
    const { loader, action } = await import("./korrigering.server");
    const { hentAlleSaker } = await import("~/saker/mock-alle-saker.server");
    const request = new Request("http://localhost/admin/korrigering?sakId=1025");
    const grunnlag = (await loader({ request } as never)).grunnlag;
    if (!grunnlag) throw new Error("Mockdataene mangler sak 1025");

    const resultat = await action({
      request: skjemapost({
        ...gyldigSkjema,
        sakId: "1025",
        versjon: String(grunnlag.versjon),
        tilSteg: "UTREDNING",
        handling: "korriger",
      }),
    } as never);

    expect(resultat).toMatchObject({
      korrigering: { nullstilteResultater: expect.arrayContaining(["VEDTATT_BELOP"]) },
    });
    const sak = hentAlleSaker(request).find((s) => s.id === 1025);
    expect(sak?.ytelser.map((ytelse) => ytelse.endeligBelop)).toEqual([null, null]);
  });
});
