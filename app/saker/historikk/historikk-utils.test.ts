import { createElement } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GavelIcon, PlusCircleIcon, TrashIcon } from "@navikt/aksel-icons";
import { HistorikkProsessListe } from "./HistorikkProsessListe";
import type { SakHendelse } from "./typer";
import {
  HendelseBullet,
  erMigreringssakMedTilbakedatertOpprettelse,
  hendelseBeskrivelse,
  hendelseTittel,
  grupperHistorikkHendelser,
  lagForrigeHendelseKart,
  utvidAutomatiskMigrertOpprettelse,
} from "./historikk-utils";

function lagHendelse(overrides: Partial<SakHendelse>): SakHendelse {
  return {
    hendelseId: "00000000-0000-0000-0000-000000000001",
    tidspunkt: "2025-01-01T12:00:00Z",
    hendelsesType: "STATUS_ENDRET",
    sakId: 1,
    steg: "UTREDNING",
    ytelseTyper: [],
    ...overrides,
  };
}

describe("hendelseBeskrivelse", () => {
  it.each([
    ["DOKUMENT_OPPRETTET", "opprettet"],
    ["DOKUMENT_SLETTET", "slettet"],
  ])("viser dokumentnavnet for %s", (hendelsesType, handling) => {
    const hendelse = lagHendelse({
      hendelsesType,
      dokumentnavn: "Saksframlegg",
      beskrivelse: "Backend-beskrivelse",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe(`Saksframlegg ${handling}`);
  });

  it.each(["DOKUMENT_OPPRETTET", "DOKUMENT_SLETTET"])(
    "viser ingen beskrivelse for %s når dokumentnavnet mangler",
    (hendelsesType) => {
      const hendelse = lagHendelse({
        hendelsesType,
        beskrivelse: "Backend-beskrivelse",
      });

      expect(hendelseBeskrivelse(hendelse)).toBeNull();
    },
  );

  it("viser hvilke felter som ble endret for SAKSINFORMASJON_ENDRET", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAKSINFORMASJON_ENDRET",
      beskrivelse: "Endret kategori og ytelser.",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Endret kategori og ytelser.");
  });

  describe("aktør i historikk", () => {
    it("beholder aktørnavnet separat fra hendelsesbeskrivelsen", () => {
      const hendelse = lagHendelse({
        opprettetAvNavn: "Ola Nordmann",
        beskrivelse: "Sak opprettet",
      });

      expect(hendelse.opprettetAvNavn).toBe("Ola Nordmann");
      expect(hendelseBeskrivelse(hendelse)).toContain("Sak opprettet");
    });
  });

  it("faller tilbake til status for SAKSINFORMASJON_ENDRET uten beskrivelse", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAKSINFORMASJON_ENDRET" });

    expect(hendelseBeskrivelse(hendelse)).toBe("Utredning");
  });

  it("viser journalposttype i stedet for duplisert beskrivelse", () => {
    const hendelse = lagHendelse({
      hendelsesType: "JOURNALPOST_OPPRETTET",
      tittel: "UTGAAENDE",
      beskrivelse: "Journalpost opprettet",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Type: Utgående");
  });

  it("viser lesbar oppgavetype i stedet for rå hendelsestype", () => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_OPPRETTET",
      tittel: "VUR",
      beskrivelse: "OPPGAVE_OPPRETTET",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Type: Vurder dokument");
  });

  it("viser tilknyttet journalpost for opprettet oppgave", () => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_OPPRETTET",
      tittel: "JFR",
      tilknyttetJournalpostId: "453857",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Type: Journalføring\nTilknyttet: 453857");
  });

  it("bruker oppgavetypenavn fra kodeverket når det er hentet", () => {
    const hendelse = lagHendelse({ hendelsesType: "OPPGAVE_OPPRETTET", tittel: "VURD_BREV" });
    const kodeverk = {
      gjelderverdier: [],
      oppgavetyper: [{ oppgavetype: "VURD_BREV", term: "Vurder brev" }],
    };

    expect(hendelseBeskrivelse(hendelse, undefined, kodeverk)).toBe("Type: Vurder brev");
  });

  it("viser hvilke saksdetaljer som ble oppdatert", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      beskrivelse: "Endret: kategori, prioritet",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Endret: kategori, prioritet");
  });

  it("formaterer kategori i saksendringer", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      saksendringer: [{ felt: "kategori", fra: "ANNET", til: "ARBEID" }],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Kategori endret fra Annet til Arbeid");
  });

  it("viser når en saksendring er satt til eller fjernet", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      saksendringer: [
        { felt: "kilde", til: "PUBLIKUM" },
        { felt: "politidistrikt", fra: "Øst politidistrikt" },
      ],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Kilde satt til Publikum\nPolitidistrikt fjernet (var Øst politidistrikt)",
    );
  });

  it("viser listeendringer med verdier som er lagt til og fjernet", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      saksendringer: [{ felt: "merking", lagtTil: ["NY", "VIKTIG"], fjernet: ["GAMMEL"] }],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Merking: lagt til NY, VIKTIG, fjernet GAMMEL");
  });

  it("viser endring i antall ytelser og arbeidsgivere", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      saksendringer: [
        { felt: "ytelser", fra: "2", til: "3" },
        { felt: "arbeidsgivere", fra: "1", til: "2" },
      ],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Ytelser endret fra 2 til 3\nArbeidsgivere endret fra 1 til 2",
    );
  });

  it("hopper over saksendringer med ukjent feltnavn", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      beskrivelse: "Endret tidligere",
      saksendringer: [
        { felt: "kategori", til: "ARBEID" },
        { felt: "nytt_backendfelt", fra: "før", til: "etter" },
      ],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Kategori satt til Arbeid");
  });

  it("viser ikke steg som fallback når saksdetaljer mangler beskrivelse", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_REDIGERT" });

    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });
});

describe("hendelseTittel", () => {
  it.each([
    ["DOKUMENT_OPPRETTET", "Dokument opprettet"],
    ["DOKUMENT_SLETTET", "Dokument slettet"],
  ])("viser %s med riktig tittel", (hendelsesType, tittel) => {
    expect(hendelseTittel(lagHendelse({ hendelsesType }))).toBe(tittel);
  });

  it("viser SAK_KOBLET som «Sak koblet» med koblet sak-id", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_KOBLET", kobletSakId: 42 });

    expect(hendelseTittel(hendelse)).toBe("Sak koblet");
    expect(hendelseBeskrivelse(hendelse)).toBe("Sak koblet til 42");
  });

  it("viser lesbar tittel når saksdetaljer er redigert", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_REDIGERT" });

    expect(hendelseTittel(hendelse)).toBe("Saksdetaljer oppdatert");
  });

  it("viser redigering av historikkinnslag uten ukjent steg", () => {
    const hendelse = lagHendelse({
      hendelsesType: "MANUELL_HENDELSE_REDIGERT",
      steg: null,
      beskrivelse: "Historikkinnslag redigert",
    });

    expect(hendelseTittel(hendelse)).toBe("Historikkinnslag redigert");
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("viser opprinnelig Access-dato for MIGRERING_ALLEREDE_FLYTTET", () => {
    const hendelse = lagHendelse({
      hendelsesType: "MIGRERING_ALLEREDE_FLYTTET",
      beskrivelse: "Koblet til sak i Access",
      opprettetIAccess: "2016-06-10",
    });

    expect(hendelseTittel(hendelse)).toBe("Koblet til sak i Access");
    expect(hendelseBeskrivelse(hendelse)).toBe("Opprinnelig opprettet i Access 10. juni 2016");
  });

  it("viser ingen beskrivelse for MIGRERING_ALLEREDE_FLYTTET uten Access-dato", () => {
    const hendelse = lagHendelse({ hendelsesType: "MIGRERING_ALLEREDE_FLYTTET" });

    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it.each([
    ["MIGRERING_PABEGYNT", "Opprettet i Watson"],
    ["MIGRERING_FULLFORT", "Saken er ferdig flyttet"],
    ["MIGRERING_ALLEREDE_FLYTTET", "Koblet til sak i Access"],
    ["SAK_FRISTILT", "Saksbehandler fjernet"],
    ["SAK_DELT", "Sak delt"],
    ["SAK_OVERFORT", "Saksbehandler endret"],
  ])("viser %s som «%s» uten steg", (hendelsesType, tittel) => {
    const hendelse = lagHendelse({ hendelsesType, beskrivelse: tittel });

    expect(hendelseTittel(hendelse)).toBe(tittel);
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });
});

describe("grupperHistorikkHendelser", () => {
  it("samler filer som ble lastet opp da saken ble opprettet", () => {
    const hendelser = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000003",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetAvNavn: "Ola Nordmann",
        opprettetVedSaksopprettelse: true,
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetAvNavn: "Ola Nordmann",
        opprettetVedSaksopprettelse: true,
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_OPPRETTET",
      }),
    ];

    const grupper = grupperHistorikkHendelser(hendelser);

    expect(grupper).toHaveLength(2);
    expect(grupper[0]).toEqual(hendelser.slice(0, 2));
    expect(grupper[1]).toEqual([hendelser[2]]);
  });

  it("lar filopplastinger etter opprettelsen stå som egne historikkinnslag", () => {
    const hendelser = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000003",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetAvNavn: "Ola Nordmann",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetAvNavn: "Ola Nordmann",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_OPPRETTET",
      }),
    ];

    expect(grupperHistorikkHendelser(hendelser)).toEqual(hendelser.map((h) => [h]));
  });

  it("samler merkede opplastinger selv om en annen hendelse ligger mellom dem", () => {
    const hendelser = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000004",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetVedSaksopprettelse: true,
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000003",
        hendelsesType: "MIGRERING_PABEGYNT",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "FIL_LASTET_OPP",
        opprettetVedSaksopprettelse: true,
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_OPPRETTET",
      }),
    ];

    const grupper = grupperHistorikkHendelser(hendelser);

    expect(grupper).toHaveLength(3);
    expect(grupper[0]).toEqual([hendelser[0], hendelser[2]]);
    expect(grupper[1]).toEqual([hendelser[1]]);
    expect(grupper[2]).toEqual([hendelser[3]]);
  });
});

describe("erMigreringssakMedTilbakedatertOpprettelse", () => {
  it("finner en migreringssak når migreringen startet etter den historiske opprettelsen", () => {
    const hendelser = [
      lagHendelse({
        hendelsesType: "MIGRERING_PABEGYNT",
        tidspunkt: "2026-03-31T10:15:00Z",
      }),
      lagHendelse({
        hendelsesType: "SAK_OPPRETTET",
        tidspunkt: "2020-03-31T10:15:00Z",
      }),
    ];

    expect(erMigreringssakMedTilbakedatertOpprettelse(hendelser)).toBe(true);
  });

  it("behandler ikke en sak som migreringssak når opprettelsestidspunktet ikke er eldre", () => {
    const hendelser = [
      lagHendelse({
        hendelsesType: "MIGRERING_PABEGYNT",
        tidspunkt: "2020-03-31T10:15:00Z",
      }),
      lagHendelse({
        hendelsesType: "SAK_OPPRETTET",
        tidspunkt: "2026-03-31T10:15:00Z",
      }),
    ];

    expect(erMigreringssakMedTilbakedatertOpprettelse(hendelser)).toBe(false);
  });
});

describe("utvidAutomatiskMigrertOpprettelse", () => {
  it("legger til «Opprettet i Watson» med «Automatisk opprettet» og fjerner aktør på «Sak opprettet» for ACCESS_MIGRERING", () => {
    const hendelser = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_OPPRETTET",
        tidspunkt: "2020-03-31T10:15:00Z",
        opprettetAvNavn: "ACCESS_MIGRERING",
      }),
    ];

    const utvidet = utvidAutomatiskMigrertOpprettelse(hendelser);

    expect(utvidet).toHaveLength(2);
    expect(utvidet[0]).toMatchObject({
      hendelseId: "00000000-0000-0000-0000-000000000001-migrert",
      hendelsesType: "MIGRERING_PABEGYNT",
      tidspunkt: "",
      opprettetAvNavn: "Automatisk opprettet",
    });
    expect(hendelseTittel(utvidet[0])).toBe("Opprettet i Watson");
    expect(utvidet[1]).toMatchObject({
      hendelseId: "00000000-0000-0000-0000-000000000001",
      hendelsesType: "SAK_OPPRETTET",
      tidspunkt: "2020-03-31T10:15:00Z",
      opprettetAvNavn: null,
    });
  });

  it("endrer ingenting for vanlige opprettelseshendelser", () => {
    const hendelser = [
      lagHendelse({
        hendelsesType: "SAK_OPPRETTET",
        opprettetAvNavn: "Ola Nordmann",
      }),
    ];

    expect(utvidAutomatiskMigrertOpprettelse(hendelser)).toEqual(hendelser);
  });
});

describe("snapshot av steg og status", () => {
  it.each([
    ["SAK_OPPRETTET", "Sak opprettet"],
    ["SAK_TILDELT", "Sak tildelt"],
  ])("viser riktig steg for %s", (hendelsesType, forventetTittel) => {
    const hendelse = lagHendelse({
      hendelsesType,
      steg: "OPPRETTET",
      status: "AKTIV",
    });

    expect(hendelseTittel(hendelse)).toBe(forventetTittel);
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("viser Steg for STATUS_ENDRET, men ikke for SAK_TILDELT", () => {
    expect(
      hendelseBeskrivelse(lagHendelse({ hendelsesType: "STATUS_ENDRET", steg: "UTREDNING" })),
    ).toBe("Steg: Utredning");
    expect(
      hendelseBeskrivelse(lagHendelse({ hendelsesType: "SAK_TILDELT", steg: "UTREDNING" })),
    ).toBeNull();
  });
});

describe("nye historikktekster", () => {
  it("viser tildelt saksbehandler", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_TILDELT",
      berortSaksbehandlerNavn: "Ola Nordmann",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Sak tildelt");
    expect(hendelseBeskrivelse(hendelse)).toBe("Til: Ola Nordmann");
    expect(hendelse.opprettetAvNavn).toBe("Kari Nordmann");
  });

  it("viser hvem saken ble delt med", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_DELT",
      berortSaksbehandlerNavn: "Ola Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Sak delt");
    expect(hendelseBeskrivelse(hendelse)).toBe("Med: Ola Nordmann");
  });

  it("viser hvem delingen ble fjernet for", () => {
    const hendelse = lagHendelse({
      hendelsesType: "DELING_FJERNET",
      berortSaksbehandlerNavn: "Ola Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Deling fjernet");
    expect(hendelseBeskrivelse(hendelse)).toBe("For: Ola Nordmann");
  });

  it("viser hvem som ble fjernet som ansvarlig saksbehandler", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_FRISTILT",
      berortSaksbehandlerNavn: "Ola Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Saksbehandler fjernet");
    expect(hendelseBeskrivelse(hendelse)).toBe("Fjernet: Ola Nordmann");
  });

  it("viser ingen beskrivelse for fjernet saksbehandler når navnet mangler", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_FRISTILT" });

    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("viser koblet sak-id", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_KOBLET", kobletSakId: 42 });

    expect(hendelseTittel(hendelse)).toBe("Sak koblet");
    expect(hendelseBeskrivelse(hendelse)).toBe("Sak koblet til 42");
  });

  it("viser ferdigstilt Gosys-oppgave og utfører", () => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_FERDIGSTILT",
      oppgaveId: "12345",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Oppgave ferdigstilt");
    expect(hendelseBeskrivelse(hendelse)).toBe("12345 ble ferdigstilt i Gosys");
    expect(hendelse.opprettetAvNavn).toBe("Kari Nordmann");
  });

  it.each([null, "", "SYSTEM"])("viser Utført i Gosys når utfører er %s", (utfører) => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_FERDIGSTILT",
      oppgaveId: "12345",
      opprettetAvNavn: utfører,
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("12345 ble ferdigstilt i Gosys\nUtført i Gosys");
  });

  it("viser oppgaveendringer og utfører", () => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_ENDRET",
      oppgaveId: "12345",
      oppgaveEndringTekst: "Frist endret fra 01.11.2026 til 15.11.2026",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Oppgave oppdatert");
    expect(hendelseBeskrivelse(hendelse)).toBe(
      "12345 ble oppdatert: Frist endret fra 01.11.2026 til 15.11.2026",
    );
    expect(hendelse.opprettetAvNavn).toBe("Kari Nordmann");
  });

  it.each([null, "", "SYSTEM"])(
    "viser oppgaveendring utført i Gosys når utfører er %s",
    (utfører) => {
      const hendelse = lagHendelse({
        hendelsesType: "OPPGAVE_ENDRET",
        oppgaveId: "12345",
        oppgaveEndringTekst: "Frist endret",
        opprettetAvNavn: utfører,
      });

      expect(hendelseBeskrivelse(hendelse)).toBe(
        "12345 ble oppdatert: Frist endret\nUtført i Gosys",
      );
    },
  );

  it("viser oppgaveendring uten endringstekst eller oppgave-id", () => {
    const utenTekst = lagHendelse({
      hendelsesType: "OPPGAVE_ENDRET",
      oppgaveId: "12345",
      opprettetAvNavn: "Kari Nordmann",
    });
    const utenOppgaveId = lagHendelse({
      hendelsesType: "OPPGAVE_ENDRET",
      oppgaveEndringTekst: "Frist endret",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseBeskrivelse(utenTekst)).toBe("12345 ble oppdatert");
    expect(hendelseBeskrivelse(utenOppgaveId)).toBeNull();
  });

  it("viser eksternt opprettet oppgave og utfører", () => {
    const hendelse = lagHendelse({
      hendelsesType: "OPPGAVE_OPPRETTET_EKSTERN",
      oppgaveId: "12345",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Ny oppgave");
    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Oppgave 12345 ble opprettet utenfor Watson og koblet til denne saken",
    );
    expect(hendelse.opprettetAvNavn).toBe("Kari Nordmann");
  });

  it.each([null, "", "SYSTEM"])(
    "viser ekstern oppgave utført i Gosys når utfører er %s",
    (utfører) => {
      const hendelse = lagHendelse({
        hendelsesType: "OPPGAVE_OPPRETTET_EKSTERN",
        oppgaveId: "12345",
        opprettetAvNavn: utfører,
      });

      expect(hendelseBeskrivelse(hendelse)).toBe(
        "Oppgave 12345 ble opprettet utenfor Watson og koblet til denne saken\nUtført i Gosys",
      );
    },
  );

  it("beholder tittelen for oppgaver opprettet i Watson", () => {
    const hendelse = lagHendelse({ hendelsesType: "OPPGAVE_OPPRETTET" });

    expect(hendelseTittel(hendelse)).toBe("Oppgave opprettet");
  });

  it("viser opprettelsestittel og utfører uten steg-tekst", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_OPPRETTET",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Sak opprettet");
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
    expect(hendelse.opprettetAvNavn).toBe("Kari Nordmann");
  });

  it("viser flytting med enhet alene (V1)", () => {
    const hendelse = lagHendelse({
      hendelsesType: "MOTTAKSENHET_ENDRET",
      fraEnhetNavn: "Enhet A",
      tilEnhetNavn: "Enhet B",
      opprettetAvNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Sak flyttet");
    expect(hendelseBeskrivelse(hendelse)).toBe("Fra: Enhet A\nTil: Enhet B");
  });

  it("viser flytting med enhet og saksbehandler (V2)", () => {
    const hendelse = lagHendelse({
      hendelsesType: "MOTTAKSENHET_ENDRET",
      fraEnhetNavn: "Enhet A",
      fraSaksbehandlerNavn: "Ola Nordmann",
      tilEnhetNavn: "Enhet B",
      tilSaksbehandlerNavn: "Kari Nordmann",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Fra: Enhet A, Ola Nordmann\nTil: Enhet B, Kari Nordmann",
    );
  });

  it("utelater den manglende linjen fra eldre hendelser", () => {
    const hendelser = [
      lagHendelse({ hendelsesType: "SAK_TILDELT", opprettetAvNavn: "Kari Nordmann" }),
      lagHendelse({ hendelsesType: "SAK_KOBLET", opprettetAvNavn: "Kari Nordmann" }),
      lagHendelse({ hendelsesType: "MOTTAKSENHET_ENDRET", opprettetAvNavn: "Kari Nordmann" }),
    ];

    expect(hendelser.map((hendelse) => hendelseTittel(hendelse))).toEqual([
      "Sak tildelt",
      "Sak koblet",
      "Sak flyttet",
    ]);
    expect(hendelser.map((hendelse) => hendelseBeskrivelse(hendelse))).toEqual([null, null, null]);
    expect(hendelser.every((hendelse) => hendelse.opprettetAvNavn === "Kari Nordmann")).toBe(true);
  });

  it("viser ytelser endret uten antall når antallet er det samme", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_REDIGERT",
      saksendringer: [{ felt: "ytelser", fra: "1", til: "1" }],
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Ytelser endret");
  });

  it("viser én arkivert fil med dokumentbeskrivelsen", () => {
    const hendelse = lagHendelse({
      hendelsesType: "JOURNALPOST_OPPRETTET",
      antallArkiverteDokumenter: 1,
      journalpostTittel: "Varsel om kontroll",
    });

    expect(hendelseTittel(hendelse)).toBe("Fil arkivert");
    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Dokument arkivert i journalpost\nVarsel om kontroll",
    );
  });

  it("viser flere arkiverte filer med dokumentbeskrivelsen", () => {
    const hendelse = lagHendelse({
      hendelsesType: "JOURNALPOST_OPPRETTET",
      antallArkiverteDokumenter: 3,
      journalpostTittel: "Varsel om kontroll",
    });

    expect(hendelseTittel(hendelse)).toBe("Filer arkivert");
    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Dokumenter arkivert i journalpost\nVarsel om kontroll",
    );
  });

  it("viser arkivering uten dokumentbeskrivelse når den mangler", () => {
    const hendelse = lagHendelse({
      hendelsesType: "JOURNALPOST_OPPRETTET",
      antallArkiverteDokumenter: 2,
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Dokumenter arkivert i journalpost");
  });

  it("viser vanlig journalpost når ingenting er arkivert", () => {
    expect(hendelseTittel(lagHendelse({ hendelsesType: "JOURNALPOST_OPPRETTET" }))).toBe(
      "Journalpost opprettet",
    );
  });

  it("viser resultat lagret og slettet", () => {
    const lagret = lagHendelse({
      hendelsesType: "SAK_RESULTAT_ENDRET",
      beskrivelse: "Resultat lagret",
    });
    const slettet = lagHendelse({
      hendelsesType: "SAK_RESULTAT_ENDRET",
      beskrivelse: "Resultat slettet",
    });

    expect(hendelseTittel(lagret)).toBe("Resultat lagret");
    expect(hendelseTittel(slettet)).toBe("Resultat slettet");
    expect(hendelseBeskrivelse(lagret)).toBeNull();
  });

  it("viser korrigering med steg, begrunnelse og hvem som meldte feilen", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_STEG_KORRIGERT",
      korrigertFraSteg: "STRAFFERETTSLIG_VURDERING",
      steg: "FORVALTNING",
      korrigeringBegrunnelse: "Flyttet ved en feil",
      berortSaksbehandlerNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Steg korrigert");
    expect(hendelseBeskrivelse(hendelse)).toBe(
      "Fra: Strafferettslig vurdering\nTil: Forvaltning\nBegrunnelse: Flyttet ved en feil\nFeilen ble meldt av: Kari Nordmann",
    );
  });

  it("viser fra og til når saksbehandler endres", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_OVERFORT",
      fraSaksbehandlerNavn: "Ola Nordmann",
      tilSaksbehandlerNavn: "Kari Nordmann",
    });

    expect(hendelseTittel(hendelse)).toBe("Saksbehandler endret");
    expect(hendelseBeskrivelse(hendelse)).toBe("Fra: Ola Nordmann\nTil: Kari Nordmann");
  });

  it("viser bare til for eldre overføringer uten forrige saksbehandler", () => {
    const hendelse = lagHendelse({
      hendelsesType: "SAK_OVERFORT",
      berortSaksbehandlerNavn: "Kari Nordmann",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Til: Kari Nordmann");
  });

  it("viser ingen beskrivelse for overføring uten navn", () => {
    expect(hendelseBeskrivelse(lagHendelse({ hendelsesType: "SAK_OVERFORT" }))).toBeNull();
  });

  it("skjuler tildeling og overføring som del av flytting", () => {
    const synlig = lagHendelse({ hendelsesType: "SAK_TILDELT" });
    const skjultTildeling = lagHendelse({ hendelsesType: "SAK_TILDELT", delAvFlytting: true });
    const skjultOverforing = lagHendelse({ hendelsesType: "SAK_OVERFORT", delAvFlytting: true });

    expect(grupperHistorikkHendelser([synlig, skjultTildeling, skjultOverforing])).toEqual([
      [synlig],
    ]);
  });
});

describe("HendelseBullet", () => {
  it.each([
    ["DOKUMENT_OPPRETTET", PlusCircleIcon],
    ["DOKUMENT_SLETTET", TrashIcon],
  ])("viser riktig ikon for %s", (hendelsesType, ikonType) => {
    const ikon = HendelseBullet({ hendelse: lagHendelse({ hendelsesType }) });

    expect(ikon.type).toBe(ikonType);
  });

  it("viser gavelikon for historisk ANMELDT-statusendring", () => {
    const ikon = HendelseBullet({
      hendelse: lagHendelse({
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "ANMELDT",
      }),
    });

    expect(ikon.type).toBe(GavelIcon);
  });
});

describe("SAK_STATUS_ENDRET (generisk hendelse fra backend for status- og arbeidsstatusendring)", () => {
  it("viser påklaget status med riktig tittel", () => {
    const forrigeHendelse = lagHendelse({
      hendelsesType: "SAK_STATUS_ENDRET",
      status: "AKTIV",
    });
    const hendelse = lagHendelse({
      hendelsesType: "SAK_STATUS_ENDRET",
      status: "PAAKLAGET",
    });

    expect(hendelseTittel(hendelse, forrigeHendelse)).toBe("Sak påklaget");
  });

  it("behandler manglende status og AKTIV som samme arbeidsstatus ved stegbytte", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "AKTIV",
        beskrivelse: "Sakens status eller steg endret",
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_OPPRETTET",
        steg: "OPPRETTET",
        status: null,
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const forrigeHendelse = lagForrigeHendelseKart(hendelser).get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak til utredning");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe("Steg: Utredning");
  });

  it("hopper over hendelser uten snapshot ved sammenligning", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000003",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "I_BERO",
        tidspunkt: "2025-01-03T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "MANUELL_HENDELSE",
        steg: null,
        status: null,
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "AKTIV",
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const forrigeHendelse = lagForrigeHendelseKart(hendelser).get(hendelser[0].hendelseId);

    expect(forrigeHendelse?.hendelseId).toBe("00000000-0000-0000-0000-000000000001");
    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak satt i bero");
  });

  it("bruker forrige hendelse i lista til å avgjøre hva som faktisk endret seg", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "I_BERO",
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: null,
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const kart = lagForrigeHendelseKart(hendelser);
    const forrigeHendelse = kart.get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak satt i bero");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe(
      "Status: I bero\nSteg: Utredning",
    );
  });

  it("viser statusendring uten forrigeHendelse som om alt er endret (bakoverkompatibelt)", () => {
    const hendelse = lagHendelse({ hendelsesType: "SAK_STATUS_ENDRET", steg: "POLITI" });

    expect(hendelseTittel(hendelse)).toBe("Sak til politi");
    expect(hendelseBeskrivelse(hendelse)).toBe("Steg: Politi");
  });

  it("viser både status- og arbeidsstatusendring samtidig", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "AVSLUTTET",
        status: null,
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDES",
        status: "VENTER_PA_VEDTAK",
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const kart = lagForrigeHendelseKart(hendelser);
    const forrigeHendelse = kart.get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak avsluttet");
  });

  it("viser ingen statusendring når kun steg endres", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "AVSLUTTET",
        status: null,
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: null,
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const kart = lagForrigeHendelseKart(hendelser);
    const forrigeHendelse = kart.get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak avsluttet");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe("Steg: Avsluttet");
  });

  it("skiller aktiv status fra sakens steg", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "AKTIV",
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "I_BERO",
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const forrigeHendelse = lagForrigeHendelseKart(hendelser).get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak tatt ut av bero");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe(
      "Status: Aktiv\nSteg: Utredning",
    );
  });

  it("viser overgang til forvaltning med status og steg på hver sin linje", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "FORVALTNING",
        status: "VENTER_PA_VEDTAK",
        beskrivelse: "Sakens status eller steg endret",
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "UTREDNING",
        status: "AKTIV",
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const forrigeHendelse = lagForrigeHendelseKart(hendelser).get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak til forvaltning");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe(
      "Status: Venter på vedtak\nSteg: Forvaltning",
    );
  });

  it("viser overgang til strafferettslig vurdering med riktig tittel", () => {
    const hendelser: SakHendelse[] = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "STRAFFERETTSLIG_VURDERING",
        status: "AKTIV",
        tidspunkt: "2025-01-02T12:00:00Z",
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000001",
        hendelsesType: "SAK_STATUS_ENDRET",
        steg: "FORVALTNING",
        status: "VENTER_PA_VEDTAK",
        tidspunkt: "2025-01-01T12:00:00Z",
      }),
    ];
    const forrigeHendelse = lagForrigeHendelseKart(hendelser).get(hendelser[0].hendelseId);

    expect(hendelseTittel(hendelser[0], forrigeHendelse)).toBe("Sak til strafferettslig vurdering");
    expect(hendelseBeskrivelse(hendelser[0], forrigeHendelse)).toBe(
      "Status: Aktiv\nSteg: Strafferettslig vurdering",
    );
  });
});

describe("filhendelser", () => {
  it("hendelseTittel returnerer 'Fil slettet' for FIL_SLETTET", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_SLETTET", status: null });
    expect(hendelseTittel(hendelse)).toBe("Fil slettet");
  });

  it("hendelseTittel returnerer 'Fil åpnet' for FIL_ÅPNET", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_ÅPNET", status: null });
    expect(hendelseTittel(hendelse)).toBe("Fil åpnet");
  });

  it("hendelseTittel returnerer 'Filnavn endret' for FIL_OMDØPT", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_OMDØPT", status: null });
    expect(hendelseTittel(hendelse)).toBe("Filnavn endret");
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("hendelseTittel returnerer 'Fil arkivert' for FIL_ARKIVERT", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_ARKIVERT", status: null });
    expect(hendelseTittel(hendelse)).toBe("Fil arkivert");
  });

  it("hendelseBeskrivelse returnerer beskrivelse fra hendelsen for FIL_ARKIVERT", () => {
    const hendelse = lagHendelse({
      hendelsesType: "FIL_ARKIVERT",
      status: null,
      beskrivelse: "Arkivert på journalpost 12345",
    });
    expect(hendelseBeskrivelse(hendelse)).toBe("Arkivert på journalpost 12345");
  });

  it("hendelseBeskrivelse returnerer null for FIL_LASTET_OPP uten beskrivelse", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_LASTET_OPP", status: null });
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("hendelseBeskrivelse returnerer null for FIL_SLETTET", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_SLETTET", status: null });
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("hendelseBeskrivelse viser filnavn for FIL_SLETTET", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_SLETTET", filnavn: "bevis.pdf" });
    expect(hendelseBeskrivelse(hendelse)).toBe("Fil: bevis.pdf");
  });

  it("hendelseBeskrivelse returnerer null for FIL_ÅPNET", () => {
    const hendelse = lagHendelse({ hendelsesType: "FIL_ÅPNET", status: null });
    expect(hendelseBeskrivelse(hendelse)).toBeNull();
  });

  it("hendelseBeskrivelse returnerer beskrivelse fra hendelsen for FIL_LASTET_OPP med beskrivelse", () => {
    const hendelse = lagHendelse({
      hendelsesType: "FIL_LASTET_OPP",
      status: null,
      beskrivelse: "Virusskanning OK",
    });
    expect(hendelseBeskrivelse(hendelse)).toBe("Virusskanning OK");
  });

  it("viser filnavn for FIL_LASTET_OPP når filnavn finnes", () => {
    const hendelse = lagHendelse({
      hendelsesType: "FIL_LASTET_OPP",
      status: null,
      filnavn: "vedlegg.pdf",
      beskrivelse: "Fil lastet opp",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Fil: vedlegg.pdf");
  });

  it("bruker beskrivelsen fra hendelsen når filnavn mangler for FIL_LASTET_OPP", () => {
    const hendelse = lagHendelse({
      hendelsesType: "FIL_LASTET_OPP",
      status: null,
      beskrivelse: "Fil lastet opp",
    });

    expect(hendelseBeskrivelse(hendelse)).toBe("Fil lastet opp");
  });

  it("viser filnavn for hver fil i gruppen «Filer lastet opp»", () => {
    const hendelser = [
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000003",
        hendelsesType: "FIL_LASTET_OPP",
        filnavn: "vedlegg.pdf",
        opprettetVedSaksopprettelse: true,
      }),
      lagHendelse({
        hendelseId: "00000000-0000-0000-0000-000000000002",
        hendelsesType: "FIL_LASTET_OPP",
        filnavn: "dokument.docx",
        opprettetVedSaksopprettelse: true,
      }),
    ];

    render(
      createElement(HistorikkProsessListe, {
        hendelser,
        redigerbar: false,
        onRediger: () => {},
        onSlett: () => {},
      }),
    );

    expect(screen.getByText("Fil: vedlegg.pdf")).toBeTruthy();
    expect(screen.getByText("Fil: dokument.docx")).toBeTruthy();
  });

  it("merker hendelser som er korrigert", () => {
    render(
      createElement(HistorikkProsessListe, {
        hendelser: [
          lagHendelse({
            hendelseId: "00000000-0000-0000-0000-000000000010",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "STRAFFERETTSLIG_VURDERING",
            korrigert: true,
          }),
        ],
        redigerbar: false,
        onRediger: () => {},
        onSlett: () => {},
      }),
    );

    expect(screen.getByText("Korrigert, telles ikke i statistikken")).toBeTruthy();
  });
});
