import { beforeEach, describe, expect, it, vi } from "vitest";

const testState = vi.hoisted(() => ({
  skalBrukeMockdata: true,
}));

const getBackendOboTokenMock = vi.hoisted(() => vi.fn().mockResolvedValue("token-123"));
const slåOppPersonMock = vi.hoisted(() => vi.fn());
const søkKontrollsakerMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ items: [], totalCount: 0 }),
);
const slaOppPersonMockServerMock = vi.hoisted(() => vi.fn());

vi.mock("~/config/env.server", () => ({
  get skalBrukeMockdata() {
    return testState.skalBrukeMockdata;
  },
}));

vi.mock("~/auth/access-token", () => ({
  getBackendOboToken: getBackendOboTokenMock,
}));

vi.mock("~/saker/api.server", () => ({
  slåOppPerson: slåOppPersonMock,
  søkKontrollsaker: søkKontrollsakerMock,
}));

vi.mock("./person-oppslag.mock.server", () => ({
  slaOppPerson: slaOppPersonMockServerMock,
}));

function lagRequest(fnr: string, erFlytting = false) {
  const formData = new FormData();
  formData.set("fnr", fnr);
  if (erFlytting) {
    formData.set("legacyPid", "100245");
    formData.set("legacyKilde", "UTREDNING");
  }
  return new Request("http://localhost/api/registrer-sak/person-oppslag", {
    method: "POST",
    body: formData,
  });
}

async function runAction(fnr: string, erFlytting = false) {
  const { action } = await import("./person-oppslag.api");
  const request = lagRequest(fnr, erFlytting);
  return action({ request });
}

describe("person-oppslag action", () => {
  beforeEach(() => {
    testState.skalBrukeMockdata = true;
    vi.clearAllMocks();
    vi.resetModules();
  });

  describe("mot ekte backend", () => {
    beforeEach(() => {
      testState.skalBrukeMockdata = false;
    });

    it("markerer søktMedHistoriskIdent=false når søkt ident er gjeldende ident", async () => {
      slåOppPersonMock.mockResolvedValue({
        type: "success",
        person: {
          navn: "Ola Testesen",
          personIdent: "12345678901",
          alder: 30,
          adresseskjermet: false,
        },
      });

      const response = await runAction("12345678901");
      const json = await response.json();

      expect(json.søktMedHistoriskIdent).toBe(false);
    });

    it("markerer søktMedHistoriskIdent=true når backend resolver til en annen (gjeldende) ident", async () => {
      slåOppPersonMock.mockResolvedValue({
        type: "success",
        person: {
          navn: "Ola Testesen",
          personIdent: "12345678901",
          alder: 30,
          adresseskjermet: false,
        },
      });

      const response = await runAction("10987654321");
      const json = await response.json();

      expect(json.søktMedHistoriskIdent).toBe(true);
      // Personen som vises/opprettes saken på skal likevel være gjeldende ident.
      expect(json.person.personnummer.replace(/\s/g, "")).toBe("12345678901");
    });

    it("søker etter eksisterende saker på gjeldende ident, ikke søkestrengen", async () => {
      slåOppPersonMock.mockResolvedValue({
        type: "success",
        person: {
          navn: "Ola Testesen",
          personIdent: "12345678901",
          alder: 30,
          adresseskjermet: false,
        },
      });

      await runAction("10987654321");

      expect(søkKontrollsakerMock).toHaveBeenCalledWith("token-123", "12345678901", 1, 100);
    });

    it("returnerer 403 og beskjed om manglende tilgang til å opprette sak når backend nekter tilgang", async () => {
      slåOppPersonMock.mockResolvedValue({ type: "ingen-tilgang" });

      const response = await runAction("12345678901");
      const json = await response.json();

      expect(response.status).toBe(403);
      expect(json.feil).toBe("Du har ikke tilgang til å opprette sak på denne personen");
    });

    it.each(["10987654321", "41987654321"])(
      "Access-oppslag på historisk nummer %s viser gjeldende nummer og varsel",
      async (historiskIdent) => {
        slåOppPersonMock.mockResolvedValue({
          type: "success",
          person: {
            navn: "Testperson",
            personIdent: "12345678901",
            alder: 30,
            adresseskjermet: false,
            kanOppretteSak: true,
          },
        });

        const response = await runAction(historiskIdent, true);
        const json = await response.json();

        expect(response.status).toBe(200);
        expect(json.person.personnummer.replace(/\s/g, "")).toBe("12345678901");
        expect(json.søktMedHistoriskIdent).toBe(true);
        expect(søkKontrollsakerMock).toHaveBeenCalledWith("token-123", "12345678901", 1, 100);
      },
    );

    it("Access-oppslag uten tilgang på gjeldende nummer returnerer ingen personopplysninger eller saker", async () => {
      slåOppPersonMock.mockResolvedValue({
        type: "success",
        person: {
          navn: "Testperson",
          personIdent: "12345678901",
          alder: 30,
          adresseskjermet: false,
          kanOppretteSak: false,
        },
      });

      const response = await runAction("10987654321", true);

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        feil: "Du har ikke tilgang til å opprette sak på denne personen",
      });
      expect(søkKontrollsakerMock).not.toHaveBeenCalled();
    });

    it("ordinært oppslag beholder personkort og sperret skjema når sak ikke kan opprettes", async () => {
      slåOppPersonMock.mockResolvedValue({
        type: "success",
        person: {
          navn: "Testperson",
          personIdent: "12345678901",
          alder: 30,
          adresseskjermet: false,
          kanOppretteSak: false,
        },
      });

      const response = await runAction("10987654321");
      expect(response.status).toBe(200);
      expect((await response.json()).person.kanOppretteSak).toBe(false);
    });

    it("Access-oppslag gjenbruker person-ikke-funnet uten persondata", async () => {
      slåOppPersonMock.mockResolvedValue({ type: "ikke-funnet" });
      const response = await runAction("10987654321", true);
      expect(await response.json()).toEqual({ person: null, eksisterendeSaker: [] });
      expect(søkKontrollsakerMock).not.toHaveBeenCalled();
    });

    it.each(["baksystem", "nettverk"])(
      "Access-oppslag gjenbruker teknisk feilhåndtering ved feil i %s",
      async (feiltype) => {
        if (feiltype === "baksystem") {
          slåOppPersonMock.mockResolvedValue({ type: "feil", melding: "Baksystem utilgjengelig" });
        } else {
          slåOppPersonMock.mockRejectedValue(new Error("Nettverk utilgjengelig"));
        }

        const response = await runAction("10987654321", true);
        const json = await response.json();

        expect(response.status).toBe(500);
        expect(json).toMatchObject({
          ok: false,
          teknisk: true,
          feil: "Det oppstod en teknisk feil.",
        });
        expect(json.feilId).toEqual(expect.any(String));
        expect(json).not.toHaveProperty("person");
        expect(json).not.toHaveProperty("eksisterendeSaker");
        expect(søkKontrollsakerMock).not.toHaveBeenCalled();
      },
    );
  });

  describe("mot mockdata", () => {
    it("forwarder søktMedHistoriskIdent fra mock-laget uendret", async () => {
      slaOppPersonMockServerMock.mockReturnValue({
        person: { navn: "Ola Testesen", personnummer: "12345678901", aktørId: "", alder: 30 },
        eksisterendeSaker: [],
        søktMedHistoriskIdent: true,
      });

      const response = await runAction("10987654321");
      const json = await response.json();

      expect(json.søktMedHistoriskIdent).toBe(true);
    });
  });
});
