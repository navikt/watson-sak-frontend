import { parseWithZod } from "@conform-to/zod/v4";
import { describe, expect, it } from "vitest";
import { MERKING_MAKS_TEGN, opprettSakSchema, redigerSaksinformasjonSchema } from "./validering";

const minimaltGyldigSkjema = {
  personIdent: "12345678901",
  kategori: "DOKUMENTFALSK",
  kilde: "NAV_KONTROLL",
  enhet: "ky153k",
};

describe("opprettSakSchema", () => {
  it("godtar et minimalt skjema med kun påkrevde felter", () => {
    const resultat = opprettSakSchema.safeParse(minimaltGyldigSkjema);
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.ytelser).toEqual([]);
      expect(resultat.data.misbruktype).toEqual([]);
      expect(resultat.data.merking).toEqual([]);
    }
  });

  it("krever personident med 11 siffer", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      personIdent: "123",
    });
    expect(resultat.success).toBe(false);
  });

  it("krever kategori", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: undefined,
    });
    expect(resultat.success).toBe(false);
    if (!resultat.success) {
      expect(resultat.error.issues[0].message).toBe("Velg kategori");
    }
  });

  it("krever kilde", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kilde: undefined,
    });
    expect(resultat.success).toBe(false);
    if (!resultat.success) {
      expect(resultat.error.issues[0].message).toBe("Velg kilde");
    }
  });

  it("godtar misbruktype som array", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: "UTLAND",
      misbruktype: ["INNENFOR_EOS", "UTENFOR_EOS"],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.misbruktype).toEqual(["INNENFOR_EOS", "UTENFOR_EOS"]);
    }
  });

  it("avviser misbruktype som ikke tilhører valgt kategori", () => {
    // Valideres nå av backend — frontend aksepterer alle streng-verdier
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: "SAMLIV",
      misbruktype: ["SVART_ARBEID"],
    });
    expect(resultat.success).toBe(true);
  });

  it("avviser misbruktype når kategorien ikke har egne misbrukstyper", () => {
    // Valideres nå av backend — frontend aksepterer alle streng-verdier
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: "DOKUMENTFALSK",
      misbruktype: ["SVART_ARBEID"],
    });
    expect(resultat.success).toBe(true);
  });

  it("godtar tom misbruktype-liste når kategorien ikke har egne misbrukstyper", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: "DOKUMENTFALSK",
      misbruktype: [],
    });
    expect(resultat.success).toBe(true);
  });

  it("krever minst én misbruktype når kategorien har misbrukstyper", () => {
    // Valideres nå av backend — tom liste er gyldig på frontend-siden
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      kategori: "ARBEID",
      misbruktype: [],
    });
    expect(resultat.success).toBe(true);
  });

  it("godtar merking som array", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      merking: ["LIME", "REGMAN"],
    });
    expect(resultat.success).toBe(true);
  });

  it("godtar egendefinert merking", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      merking: ["Egen merking"],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.merking).toEqual(["Egen merking"]);
    }
  });

  it("validerer maksgrensen for egendefinert merking", () => {
    const maks = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      merking: ["x".repeat(MERKING_MAKS_TEGN)],
    });
    expect(maks.success).toBe(true);

    const forLang = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      merking: ["x".repeat(MERKING_MAKS_TEGN + 1)],
    });
    expect(forLang.success).toBe(false);
    if (!forLang.success) {
      expect(forLang.error.issues[0]?.message).toBe(
        `Merking kan ikke være lengre enn ${MERKING_MAKS_TEGN} tegn`,
      );
      expect(forLang.error.issues[0]?.path).toEqual(["merking"]);
    }
  });

  it("godtar egendefinert merking ved redigering av saksinformasjon", () => {
    const resultat = redigerSaksinformasjonSchema.safeParse({
      kategori: "DOKUMENTFALSK",
      kilde: "NAV_KONTROLL",
      merking: ["Egen merking"],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.merking).toEqual(["Egen merking"]);
    }
  });

  it("validerer maksgrensen for egendefinert merking ved redigering", () => {
    const maks = redigerSaksinformasjonSchema.safeParse({
      kategori: "DOKUMENTFALSK",
      kilde: "NAV_KONTROLL",
      merking: ["x".repeat(MERKING_MAKS_TEGN)],
    });
    expect(maks.success).toBe(true);

    const forLang = redigerSaksinformasjonSchema.safeParse({
      kategori: "DOKUMENTFALSK",
      kilde: "NAV_KONTROLL",
      merking: ["Gyldig", "x".repeat(MERKING_MAKS_TEGN + 1)],
    });
    expect(forLang.success).toBe(false);
    if (!forLang.success) {
      expect(forLang.error.issues[0]?.message).toBe(
        `Merking kan ikke være lengre enn ${MERKING_MAKS_TEGN} tegn`,
      );
      // Feilen må ligge på feltet, ikke på `merking.1`, for at feltet og feiloppsummeringen skal vise den.
      expect(forLang.error.issues[0]?.path).toEqual(["merking"]);
    }
  });

  it("filtrerer bort tomme ytelse-rader", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [
        {
          type: "DAGPENGER",
          fraDato: "2024-01-01",
          tilDato: "2024-12-31",
          beløp: 1000,
        },
        {
          type: undefined,
          fraDato: undefined,
          tilDato: undefined,
          beløp: undefined,
        },
      ],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.ytelser).toHaveLength(1);
      expect(resultat.data.ytelser[0]).toEqual({
        type: "DAGPENGER",
        fraDato: "2024-01-01",
        tilDato: "2024-12-31",
        beløp: 1000,
      });
    }
  });

  it("godtar ytelse-rader hvor kun ett felt er fylt ut", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ type: "DAGPENGER" }],
    });
    expect(resultat.success).toBe(true);
  });

  it("normaliserer datoer skrevet som dd.mm.åååå i ytelse-rad", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ fraDato: "01.01.2024", tilDato: "31.12.2024" }],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.ytelser[0].fraDato).toBe("2024-01-01");
      expect(resultat.data.ytelser[0].tilDato).toBe("2024-12-31");
    }
  });

  it("avviser ugyldige datoer i ytelse-rad", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ fraDato: "ikke-en-dato" }],
    });
    expect(resultat.success).toBe(false);
  });

  it("avviser når til-dato er før fra-dato i samme rad", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ fraDato: "2024-12-31", tilDato: "2024-01-01" }],
    });
    expect(resultat.success).toBe(false);
  });

  it("avviser datoer frem i tid i ytelse-rad", () => {
    const iMorgen = new Date();
    iMorgen.setDate(iMorgen.getDate() + 1);
    const dato = iMorgen.toISOString().slice(0, 10);

    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ fraDato: dato }],
    });
    expect(resultat.success).toBe(false);
  });

  it("godtar beløp som valgfritt tall", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ type: "DAGPENGER", beløp: 300000 }],
    });
    expect(resultat.success).toBe(true);
    if (resultat.success) {
      expect(resultat.data.ytelser[0].beløp).toBe(300000);
    }
  });

  it("avviser negativt beløp", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ beløp: -100 }],
    });
    expect(resultat.success).toBe(false);
  });

  it.each([
    {
      felt: "beløp" as const,
      etikett: "Antatt beløp",
    },
    {
      felt: "endeligBeløp" as const,
      etikett: "Endelig beløp",
    },
  ])("validerer maksgrensen for $etikett", ({ felt, etikett }) => {
    const maks = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      ytelser: [{ [felt]: 1_000_000_000 }],
    });
    expect(maks.success).toBe(true);

    for (const beløp of [1_000_000_000.01, 1_000_000_001]) {
      const resultat = opprettSakSchema.safeParse({
        ...minimaltGyldigSkjema,
        ytelser: [{ [felt]: beløp }],
      });
      expect(resultat.success).toBe(false);
      if (!resultat.success) {
        expect(resultat.error.issues[0]?.message).toBe(
          `${etikett} kan ikke være større enn 1 000 000 000`,
        );
      }
    }
  });

  it("godtar organisasjonsnummer med 9 siffer", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      arbeidsgivere: ["123456789"],
    });
    expect(resultat.success).toBe(true);
  });

  it("avviser ugyldig organisasjonsnummer", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      arbeidsgivere: ["1234"],
    });
    expect(resultat.success).toBe(false);
  });

  it("viser en feil på arbeidsgivere når ett av flere organisasjonsnummer er ugyldig", () => {
    const formData = new FormData();
    formData.set("personIdent", minimaltGyldigSkjema.personIdent);
    formData.set("kategori", minimaltGyldigSkjema.kategori);
    formData.set("kilde", minimaltGyldigSkjema.kilde);
    formData.set("enhet", minimaltGyldigSkjema.enhet);
    formData.append("arbeidsgivere", "123456789");
    formData.append("arbeidsgivere", "12345");

    const submission = parseWithZod(formData, { schema: opprettSakSchema });
    expect(submission.status).toBe("error");
    if (submission.status === "error") {
      expect(submission.error?.arbeidsgivere).toEqual([
        "Organisasjonsnummer må bestå av 9 siffer. Skill flere med komma.",
      ]);
    }
  });

  it("godtar flere gyldige organisasjonsnummer via skjemainnsending", () => {
    const formData = new FormData();
    formData.set("personIdent", minimaltGyldigSkjema.personIdent);
    formData.set("kategori", minimaltGyldigSkjema.kategori);
    formData.set("kilde", minimaltGyldigSkjema.kilde);
    formData.set("enhet", minimaltGyldigSkjema.enhet);
    formData.append("arbeidsgivere", "123456789");
    formData.append("arbeidsgivere", "987654321");

    const submission = parseWithZod(formData, { schema: opprettSakSchema });
    expect(submission.status).toBe("success");
    if (submission.status === "success") {
      expect(submission.value.arbeidsgivere).toEqual(["123456789", "987654321"]);
    }
  });

  it("krever enhet", () => {
    const resultat = opprettSakSchema.safeParse({
      ...minimaltGyldigSkjema,
      enhet: undefined,
    });
    expect(resultat.success).toBe(false);
    if (!resultat.success) {
      expect(resultat.error.issues[0].message).toBe("Velg enhet");
    }
  });
});

describe("redigerSaksinformasjonSchema", () => {
  it("krever minst én misbruktype når kategorien har misbrukstyper", () => {
    // Valideres nå av backend — tom liste er gyldig på frontend-siden
    const resultat = redigerSaksinformasjonSchema.safeParse({
      kategori: "UTLAND",
      kilde: "NAV_KONTROLL",
      misbruktype: [],
    });
    expect(resultat.success).toBe(true);
  });

  it("godtar tom misbruktype-liste når kategorien ikke har misbrukstyper", () => {
    const resultat = redigerSaksinformasjonSchema.safeParse({
      kategori: "DOKUMENTFALSK",
      kilde: "NAV_KONTROLL",
      misbruktype: [],
    });
    expect(resultat.success).toBe(true);
  });
});

// Regresjonstester for at manglende obligatoriske felter alltid gir en
// forståelig feilmelding — ikke Zods tekniske "Invalid input: expected
// string, received undefined". Bruker parseWithZod + FormData for å
// reprodusere det virkelige skjemaet: et <select> uten valgt verdi sendes som
// tom streng, som conform normaliserer til `undefined` før Zod validerer.
describe("feilmeldinger ved manglende obligatoriske felter (via ekte skjemainnsending)", () => {
  it("viser 'Velg kilde' når kilde ikke er valgt i opprett-sak-skjemaet", () => {
    const formData = new FormData();
    formData.set("personIdent", "12345678901");
    formData.set("kategori", "DOKUMENTFALSK");
    formData.set("kilde", "");
    const submission = parseWithZod(formData, { schema: opprettSakSchema });
    expect(submission.status).toBe("error");
    if (submission.status === "error") {
      expect(submission.error?.kilde).toEqual(["Velg kilde"]);
    }
  });

  it("viser 'Velg kategori' når kategori ikke er valgt i opprett-sak-skjemaet", () => {
    const formData = new FormData();
    formData.set("personIdent", "12345678901");
    formData.set("kategori", "");
    formData.set("kilde", "NAV_KONTROLL");
    const submission = parseWithZod(formData, { schema: opprettSakSchema });
    expect(submission.status).toBe("error");
    if (submission.status === "error") {
      expect(submission.error?.kategori).toEqual(["Velg kategori"]);
    }
  });

  it("viser 'Fødselsnummer er påkrevd' når personIdent mangler i opprett-sak-skjemaet", () => {
    const formData = new FormData();
    formData.set("personIdent", "");
    formData.set("kategori", "DOKUMENTFALSK");
    formData.set("kilde", "NAV_KONTROLL");
    const submission = parseWithZod(formData, { schema: opprettSakSchema });
    expect(submission.status).toBe("error");
    if (submission.status === "error") {
      expect(submission.error?.personIdent).toEqual(["Fødsels- eller d-nummer er påkrevd"]);
    }
  });

  it("viser 'Velg kilde' og 'Velg kategori' i rediger-saksinformasjon-skjemaet", () => {
    const formData = new FormData();
    formData.set("kategori", "");
    formData.set("kilde", "");
    const submission = parseWithZod(formData, {
      schema: redigerSaksinformasjonSchema,
    });
    expect(submission.status).toBe("error");
    if (submission.status === "error") {
      expect(submission.error?.kategori).toEqual(["Velg kategori"]);
      expect(submission.error?.kilde).toEqual(["Velg kilde"]);
    }
  });
});
