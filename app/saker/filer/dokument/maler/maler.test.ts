import { describe, expect, it } from "vitest";
import type { DokumentInnhold } from "~/saker/filer/typer";
import { anmeldelsemal } from "./anmeldelse";
import { arbeidRapportmal } from "./arbeid";
import { ensligForsørgerRapportmal } from "./enslig-forsørger";
import { BREVMAL_BESKRIVELSE, byggMalInnhold, MAL_KATEGORI, type MalId } from "./index";
import { innhentingsbrevmal } from "./innhentingsbrev";
import { utlandRapportmal } from "./utland";

function variabelIder(innhold: DokumentInnhold): string[] {
  return (
    JSON.stringify(innhold)
      .match(/"variabelId":"([^"]+)"/g)
      ?.map((treff) => treff.replace(/"variabelId":"|"/g, "")) ?? []
  );
}

const MALER: { id: MalId; bygger: typeof arbeidRapportmal }[] = [
  { id: "arbeid", bygger: arbeidRapportmal },
  { id: "enslig-forsørger", bygger: ensligForsørgerRapportmal },
  { id: "utland", bygger: utlandRapportmal },
];

describe("rapportmaler", () => {
  it.each(MALER)("$id: bygger gyldig dokumentinnhold for straffesak", ({ bygger }) => {
    const innhold = bygger({ erStraffesak: true });

    expect(innhold.length).toBeGreaterThan(0);
    for (const node of innhold) {
      expect(node).toHaveProperty("type");
      expect(node).toHaveProperty("children");
    }
  });

  it.each(MALER)("$id: bygger gyldig dokumentinnhold for ikke-straffesak", ({ bygger }) => {
    const innhold = bygger({ erStraffesak: false });

    expect(innhold.length).toBeGreaterThan(0);
    for (const node of innhold) {
      expect(node).toHaveProperty("type");
      expect(node).toHaveProperty("children");
    }
  });

  it.each(MALER)("$id: straffesak og ikke-straffesak gir ulikt innhold", ({ bygger }) => {
    const straffesak = bygger({ erStraffesak: true });
    const ikkeStraffesak = bygger({ erStraffesak: false });

    expect(JSON.stringify(straffesak)).not.toBe(JSON.stringify(ikkeStraffesak));
  });

  it.each(MALER)("$id: setter inn relevante standardvariabler", ({ bygger }) => {
    const variabler = variabelIder(bygger({ erStraffesak: false }));

    expect(variabler).toEqual(
      expect.arrayContaining(["navn", "fødselsnummer", "dagens-dato", "saksbehandler", "avdeling"]),
    );
  });

  it.each(MALER)("$id: starter med standardisert kontrollrapport-header", ({ bygger }) => {
    const innhold = bygger({ erStraffesak: false });

    expect(innhold.slice(0, 2)).toEqual([
      {
        type: "table",
        rammer: false,
        children: [
          {
            type: "tr",
            children: [
              {
                type: "td",
                children: [
                  {
                    type: "img",
                    url: "/nav-logo.svg",
                    alt: "NAV",
                    erStatisk: true,
                    children: [{ text: "" }],
                  },
                ],
              },
              {
                type: "td",
                children: [
                  {
                    type: "p",
                    justering: "right",
                    bevarLinjeskift: true,
                    children: [
                      { text: "Unntatt offentlighet.\n" },
                      { text: "jf. Lov om off. § 13 jf. NAV-loven § 7", italic: true },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      { type: "h1", children: [{ text: "Kontrollrapport" }] },
    ]);
  });

  it("byggMalInnhold delegerer til innhentingsbrevet uavhengig av straffesak", () => {
    const straffesak = byggMalInnhold({ malId: "innhentingsbrev", erStraffesak: true });
    const ikkeStraffesak = byggMalInnhold({ malId: "innhentingsbrev", erStraffesak: false });

    expect(JSON.stringify(straffesak)).toBe(JSON.stringify(innhentingsbrevmal()));
    expect(JSON.stringify(ikkeStraffesak)).toBe(JSON.stringify(innhentingsbrevmal()));
  });

  it("byggMalInnhold delegerer til riktig mal basert på malId", () => {
    const arbeid = byggMalInnhold({ malId: "arbeid", erStraffesak: false });
    const utland = byggMalInnhold({ malId: "utland", erStraffesak: false });

    expect(JSON.stringify(arbeid)).toBe(JSON.stringify(arbeidRapportmal({ erStraffesak: false })));
    expect(JSON.stringify(utland)).toBe(JSON.stringify(utlandRapportmal({ erStraffesak: false })));
  });
});

describe("innhentingsbrev", () => {
  const innhold = innhentingsbrevmal();

  it("bygger gyldig dokumentinnhold", () => {
    expect(innhold.length).toBeGreaterThan(0);
    for (const node of innhold) {
      expect(node).toHaveProperty("type");
      expect(node).toHaveProperty("children");
    }
  });

  it("har tittel «Innhentingsbrev» etter logo-headeren", () => {
    expect(innhold[0]).toHaveProperty("type", "table");
    expect(innhold[1]).toEqual({ type: "h1", children: [{ text: "Innhentingsbrev" }] });
  });

  it("setter inn relevante standardvariabler", () => {
    expect(variabelIder(innhold)).toEqual(
      expect.arrayContaining([
        "navn",
        "fødselsnummer",
        "saksnummer",
        "dagens-dato",
        "saksbehandler",
        "avdeling",
      ]),
    );
  });

  it("tar med lovtekstene som vedlegg", () => {
    const tekst = JSON.stringify(innhold);
    expect(tekst).toContain("Vedlegg: Lovtekster");
    expect(tekst).toContain("Folketrygdloven § 21-4 første, tredje og sjette ledd");
    expect(tekst).toContain("Forvaltningsloven § 14");
  });
});

describe("anmeldelse", () => {
  const innhold = anmeldelsemal();

  it("bygger gyldig dokumentinnhold", () => {
    expect(innhold.length).toBeGreaterThan(0);
    for (const node of innhold) {
      expect(node).toHaveProperty("type");
      expect(node).toHaveProperty("children");
    }
  });

  it("har tittel «Anmeldelse» og egen hjemmel for unntak fra offentlighet", () => {
    expect(innhold[1]).toEqual({ type: "h1", children: [{ text: "Anmeldelse" }] });
    expect(JSON.stringify(innhold[0])).toContain("offl. § 24 andre ledd andre punktum");
  });

  it("setter inn relevante standardvariabler", () => {
    expect(variabelIder(innhold)).toEqual(
      expect.arrayContaining([
        "navn",
        "fødselsnummer",
        "saksnummer",
        "dagens-dato",
        "saksbehandler",
        "avdeling",
      ]),
    );
  });

  it("byggMalInnhold gir samme anmeldelse uavhengig av straffesak", () => {
    expect(JSON.stringify(byggMalInnhold({ malId: "anmeldelse", erStraffesak: false }))).toBe(
      JSON.stringify(innhold),
    );
  });
});

describe("PID-feltet", () => {
  const pidCelle = JSON.stringify({
    type: "td",
    children: [{ type: "p", children: [{ text: "PID:" }] }],
  });
  const saksnummerCelle = JSON.stringify({
    type: "td",
    children: [
      {
        type: "p",
        children: [{ type: "variabel", variabelId: "saksnummer", children: [{ text: "" }] }],
      },
    ],
  });

  it.each([
    ...MALER.map(({ id, bygger }) => ({ id, innhold: bygger({ erStraffesak: false }) })),
    { id: "anmeldelse", innhold: anmeldelsemal() },
  ])("$id: PID er saksnummeret", ({ innhold }) => {
    expect(JSON.stringify(innhold)).toContain(`${pidCelle},${saksnummerCelle}`);
  });
});

describe("orienteringsbrev til bruker", () => {
  const BREV: { id: MalId; tittel: string }[] = [
    {
      id: "orientering-innhenting-konto",
      tittel: "Nav kontroll innhenter opplysninger fra finansinstitusjon",
    },
    {
      id: "orientering-innhenting-valutaregister",
      tittel: "Nav kontroll innhenter opplysninger fra Valutaregisteret",
    },
    {
      id: "orientering-avsluttet-innhenting-konto",
      tittel: "Informasjon om avsluttet undersøkelse",
    },
    {
      id: "orientering-anmeldelse",
      tittel: "Informasjon om anmeldelse",
    },
    {
      id: "orientering-henleggelse",
      tittel: "Vi anmelder ikke saken din",
    },
  ];

  it.each(BREV)("$id: er en brevmal med beskrivelse", ({ id }) => {
    expect(MAL_KATEGORI[id]).toBe("brev");
    expect(BREVMAL_BESKRIVELSE[id]).toBeTruthy();
  });

  it.each(BREV)(
    "$id: har riktig tittel og er ikke merket unntatt offentlighet",
    ({ id, tittel }) => {
      const innhold = byggMalInnhold({ malId: id, erStraffesak: false });
      const tekst = JSON.stringify(innhold);

      expect(innhold).toContainEqual({ type: "h1", children: [{ text: tittel }] });
      expect(tekst).not.toContain("Unntatt offentlighet");
      expect(tekst).toContain("/nav-logo.svg");
    },
  );

  it.each(BREV)("$id: setter inn relevante standardvariabler", ({ id }) => {
    const innhold = byggMalInnhold({ malId: id, erStraffesak: false });

    expect(variabelIder(innhold)).toEqual(
      expect.arrayContaining([
        "navn",
        "fødselsnummer",
        "saksnummer",
        "dagens-dato",
        "saksbehandler",
        "avdeling",
      ]),
    );
  });
});

describe("innhentings- og purrebrev til eksterne parter", () => {
  const BREV: MalId[] = [
    "innhenting-arbeidstilsynet",
    "innhenting-bostyrer",
    "innhenting-grensekontroll",
    "purrebrev",
    "purrebrev-nr-2",
  ];

  it.each(BREV)("%s: er en brevmal med beskrivelse", (id) => {
    expect(MAL_KATEGORI[id]).toBe("brev");
    expect(BREVMAL_BESKRIVELSE[id]).toBeTruthy();
  });

  it.each(BREV)("%s: er merket unntatt offentlighet og har begge hjemmelsalternativene", (id) => {
    const tekst = JSON.stringify(byggMalInnhold({ malId: id, erStraffesak: false }));

    expect(tekst).toContain("jf. offl. § 13, jf. Nav-loven § 7");
    expect(tekst).toContain("folketrygdloven § 21-4 første, tredje og sjette ledd");
    expect(tekst).toContain("folketrygdloven § 21-4 a første og tredje ledd");
    expect(tekst).toContain("forvaltningsloven § 14");
  });

  it.each(BREV)("%s: setter inn referanse, dato og saksbehandler", (id) => {
    expect(variabelIder(byggMalInnhold({ malId: id, erStraffesak: false }))).toEqual(
      expect.arrayContaining(["saksnummer", "dagens-dato", "saksbehandler", "avdeling"]),
    );
  });

  it.each(["purrebrev", "purrebrev-nr-2"] as MalId[])("%s: har lovtekstene som vedlegg", (id) => {
    expect(JSON.stringify(byggMalInnhold({ malId: id, erStraffesak: false }))).toContain(
      "Vedlegg: Lovtekster",
    );
  });

  it("purrebrev nr. 2 varsler om mulig anmeldelse", () => {
    expect(
      JSON.stringify(byggMalInnhold({ malId: "purrebrev-nr-2", erStraffesak: false })),
    ).toContain("folketrygdloven § 25-12 andre ledd");
  });
});

describe("tabellrammer i maler", () => {
  const ALLE_MALER = Object.keys(MAL_KATEGORI) as MalId[];

  function tabeller(noder: unknown[]): Record<string, unknown>[] {
    return noder.flatMap((node) => {
      if (!node || typeof node !== "object") return [];
      const element = node as Record<string, unknown>;
      const barn = tabeller((element.children as unknown[]) ?? []);
      return element.type === "table" ? [element, ...barn] : barn;
    });
  }

  it.each(ALLE_MALER)("%s: alle tabeller har eksplisitt rammeflagg", (malId) => {
    const alle = tabeller(byggMalInnhold({ malId, erStraffesak: false }));

    expect(alle.length).toBeGreaterThan(0);
    for (const tabell of alle) expect(typeof tabell.rammer).toBe("boolean");
  });

  it.each(ALLE_MALER)("%s: øverste tabell er en oppstilling uten rammer", (malId) => {
    const [øverste] = tabeller(byggMalInnhold({ malId, erStraffesak: false }));

    expect(øverste.rammer).toBe(false);
  });
});

type Node = { text?: string; variabelId?: string; children?: Node[] };

/** Teksten rett foran hver «avdeling»-variabel i innholdet. */
function tekstForanAvdeling(noder: Node[]): string[] {
  return noder.flatMap((node) => {
    const barn = node.children ?? [];
    const her = barn.flatMap((b, i) =>
      b.variabelId === "avdeling" ? [barn[i - 1]?.text ?? ""] : [],
    );
    return [...her, ...tekstForanAvdeling(barn)];
  });
}

describe("avdeling-variabelen i maler", () => {
  const alleMaler = Object.keys(MAL_KATEGORI) as MalId[];

  it.each(
    alleMaler.flatMap((malId) => [true, false].map((erStraffesak) => ({ malId, erStraffesak }))),
  )("$malId (straffesak: $erStraffesak): står etter «Nav kontroll »", ({ malId, erStraffesak }) => {
    const innhold = byggMalInnhold({ malId, erStraffesak }) as Node[];

    for (const tekst of tekstForanAvdeling(innhold)) {
      expect(tekst.endsWith("Nav kontroll ")).toBe(true);
    }
  });
});
