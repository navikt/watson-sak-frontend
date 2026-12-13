import { z } from "zod";

/** Maks lengde på politidistrikt. Samme grense som i watson-admin-api. */
const POLITIDISTRIKT_MAKS_LENGDE = 100;
/** Maks lengde på politiets saksreferanse. Samme grense som i watson-admin-api. */
export const POLITIETS_SAKSREFERANSE_MAKS_LENGDE = 100;

const kontrollsakStegSchema = z.enum([
  "OPPRETTET",
  "UTREDNING",
  // Eldre mock- og historikkdata bruker fortsatt disse verdiene.
  "UTREDES",
  "FORVALTNING",
  "STRAFFERETTSLIG_VURDERING",
  "POLITI",
  "ANMELDT",
  "AVSLUTTET",
]);

export const kontrollsakStatusSchema = z.enum([
  "AKTIV",
  "VENTER_PA_INFORMASJON",
  "VENTER_PA_VEDTAK",
  "VENTER_PA_RESULTAT",
  "PAAKLAGET",
  "I_BERO",
]);

export const kontrollsakAvvisningsgrunnSchema = z.enum([
  "AVVIST_HABILITET",
  "AVVIST_SKJERMING",
  "AVVIST_VERGE",
]);
export type KontrollsakAvvisningsgrunn = z.infer<typeof kontrollsakAvvisningsgrunnSchema>;

const kontrollsakKategoriSchema = z.string();
const kontrollsakKildeSchema = z.string();
const kontrollsakMisbrukstypeSchema = z.string();
const kontrollsakPrioritetSchema = z.enum(["LAV", "NORMAL", "HOY"]);

/** Fjernes når backend er ferdig migrert til ORIENTERINGSNOTAT. */
export function normaliserKontrollnotat(v: unknown): unknown {
  return v === "KONTROLLNOTAT" ? "ORIENTERINGSNOTAT" : v;
}

const resultatTypeSchema = z.preprocess(
  normaliserKontrollnotat,
  z.enum([
    "ORIENTERINGSNOTAT",
    "FEILUTBETALINGSSAK_ORDINAER",
    "FEILUTBETALINGSSAK_POTENSIELL_STRAFFESAK",
    "HENLAGT",
    "SAKEN_SKAL_VURDERES_FOR_ANMELDELSE",
    "SAKEN_SKAL_IKKE_VURDERES_FOR_ANMELDELSE",
    "ANMELDT",
    "FORELEGG",
    "BOT",
    "PATALEUNNLATELSE",
    "FRIFINNELSE",
    "DOMFELLELSE",
  ]),
);
export type ResultatType = z.infer<typeof resultatTypeSchema>;

const normalisertResultatverdiSchema = z.preprocess(normaliserKontrollnotat, z.string());
const henleggelsesarsakSchema = normalisertResultatverdiSchema;

const endeligUtfallResponseSchema = z.object({
  type: normalisertResultatverdiSchema,
  henleggelsesarsak: henleggelsesarsakSchema.nullable().optional(),
});

const strafferabattLiggetidSchema = z.enum(["INGEN", "NAV", "POLITIET", "BEGGE"]);

const resultatResponseSchema = z.object({
  utredning: z
    .object({
      type: normalisertResultatverdiSchema,
      belop: z.number().nullable().optional(),
      henleggelsesarsak: henleggelsesarsakSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
  forvaltning: z
    .object({
      type: normalisertResultatverdiSchema,
      endeligUtfall: endeligUtfallResponseSchema.nullable().optional(),
      tilbakekrevdBelop: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  strafferettsligVurdering: z
    .object({
      type: normalisertResultatverdiSchema,
      henleggelsesarsak: henleggelsesarsakSchema.nullable().optional(),
      anmeldtBelop: z.number().nullable().optional(),
      politidistrikt: z.string().nullable().optional(),
      politietsSaksreferanse: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  politi: z
    .object({
      type: normalisertResultatverdiSchema,
      henleggelsesarsak: henleggelsesarsakSchema.nullable().optional(),
      begrunnelse: z.string().nullable().optional(),
      belop: z.number().nullable().optional(),
      domsdato: z.string().nullable().optional(),
      ubetingetFengselMaaneder: z.number().nullable().optional(),
      ubetingetFengselDager: z.number().nullable().optional(),
      betingetFengselMaaneder: z.number().nullable().optional(),
      betingetFengselDager: z.number().nullable().optional(),
      samfunnsstraffTimer: z.number().nullable().optional(),
      domfeltBelop: z.number().nullable().optional(),
      bot: z.number().nullable().optional(),
      siviltRettskrav: z.number().nullable().optional(),
      tilstaaelsesdom: z.boolean().nullable().optional(),
      medvirker: z.boolean().nullable().optional(),
      emkBrudd: z.boolean().nullable().optional(),
      strafferabattLiggetid: strafferabattLiggetidSchema.nullable().optional(),
      /** Eldre registreringer. Nye resultater bruker feltene over. */
      detaljer: z.string().nullable().optional(),
      belopTilbakekrevd: z.number().nullable().optional(),
      strafferabatt: z.boolean().nullable().optional(),
      strafferabattProsent: z.number().nullable().optional(),
    })
    .nullable()
    .optional(),
  endeligUtfall: endeligUtfallResponseSchema.nullable().optional(),
});

const lagreResultatRequestSchema = z.object({
  versjon: z.literal(1),
  steg: kontrollsakStegSchema,
  utredning: z
    .object({
      type: z.enum([
        "FEILUTBETALINGSSAK_ORDINAER",
        "FEILUTBETALINGSSAK_POTENSIELL_STRAFFESAK",
        "HENLAGT",
      ]),
      henleggelsesarsak: henleggelsesarsakSchema.optional(),
    })
    .optional(),
  forvaltning: z
    .object({
      type: z.enum([
        "SAKEN_SKAL_VURDERES_FOR_ANMELDELSE",
        "SAKEN_SKAL_IKKE_VURDERES_FOR_ANMELDELSE",
      ]),
      endeligUtfall: z
        .object({
          type: z.preprocess(
            normaliserKontrollnotat,
            z.enum(["FEILUTBETALINGSSAK_ORDINAER", "ORIENTERINGSNOTAT", "HENLAGT"]),
          ),
          henleggelsesarsak: henleggelsesarsakSchema.optional(),
        })
        .optional(),
      tilbakekrevdBelop: z.number().nonnegative().optional(),
    })
    .optional(),
  strafferettsligVurdering: z
    .object({
      type: z.enum(["ANMELDT", "FEILUTBETALINGSSAK_ORDINAER", "HENLAGT"]),
      henleggelsesarsak: henleggelsesarsakSchema.optional(),
      anmeldtBelop: z.number().nonnegative().optional(),
      politidistrikt: z.string().trim().min(1).max(POLITIDISTRIKT_MAKS_LENGDE).optional(),
    })
    .optional(),
  politi: z
    .object({
      type: z.enum(["HENLAGT", "FORELEGG", "PATALEUNNLATELSE", "FRIFINNELSE", "DOMFELLELSE"]),
      henleggelsesarsak: henleggelsesarsakSchema.optional(),
      begrunnelse: z.string().optional(),
      belop: z.number().nonnegative().optional(),
      domsdato: z.string().optional(),
      ubetingetFengselMaaneder: z.number().int().nonnegative().optional(),
      ubetingetFengselDager: z.number().int().nonnegative().optional(),
      betingetFengselMaaneder: z.number().int().nonnegative().optional(),
      betingetFengselDager: z.number().int().nonnegative().optional(),
      samfunnsstraffTimer: z.number().int().nonnegative().optional(),
      domfeltBelop: z.number().nonnegative().optional(),
      bot: z.number().nonnegative().optional(),
      siviltRettskrav: z.number().nonnegative().optional(),
      tilstaaelsesdom: z.boolean().optional(),
      medvirker: z.boolean().optional(),
      emkBrudd: z.boolean().optional(),
      strafferabattLiggetid: strafferabattLiggetidSchema.optional(),
    })
    .optional(),
  ytelser: z
    .array(
      z.object({
        id: z.string().uuid(),
        belop: z.number().nonnegative().optional(),
        endeligBelop: z.number().nonnegative().optional(),
      }),
    )
    .optional(),
  /** Nav Kontroll påklager politiets henleggelse. Saken får status PAAKLAGET og blir hos politiet. */
  paaklaget: z.boolean().optional(),
});

export type LagreResultatRequest = z.infer<typeof lagreResultatRequestSchema>;

export const tillatteHandlingerResponseSchema = z.object({
  versjon: z.number(),
  tilstand: z.object({
    steg: kontrollsakStegSchema,
    status: kontrollsakStatusSchema.nullable(),
    statusFørBero: kontrollsakStatusSchema.nullable(),
    resultat: resultatResponseSchema.nullable(),
    ytelser: z.array(
      z.object({
        id: z.string().uuid(),
        type: z.string(),
        periodeFra: z.string().nullable(),
        periodeTil: z.string().nullable(),
        belop: z.number().nullable(),
        endeligBelop: z.number().nullable(),
      }),
    ),
  }),
  handlinger: z.array(
    z.object({
      type: z.enum([
        "FLYTT_TIL_NESTE_STEG",
        "ENDRE_STATUS",
        "REGISTRER_RESULTAT",
        "HENLEGG",
        "SETT_I_BERO",
        "TA_UT_AV_BERO",
      ]),
      metode: z.enum(["POST", "PUT"]),
      sti: z.string(),
      resultatType: resultatTypeSchema.nullable().optional(),
    }),
  ),
  tillatteSteg: z.array(kontrollsakStegSchema),
  muligeNesteSteg: z.array(kontrollsakStegSchema).optional(),
  tillatteStatuser: z.array(kontrollsakStatusSchema.nullable()),
  tillatteResultater: z.array(resultatTypeSchema),
  paakrevdeRegistreringer: z.array(z.string()),
  paakrevdeRegistreringerPerSteg: z.record(z.string(), z.array(z.string())),
  feltskjema: z.array(
    z.object({
      felt: z.string(),
      etikett: z.string(),
      datatype: z.enum(["enum", "tekst", "boolsk", "tall", "heltall", "dato", "belop"]),
      paakrevd: z.boolean(),
      /** Vilkår for når feltet gjelder og er påkrevd, for eksempel `politi.type=DOMFELLELSE`. */
      paakrevdNar: z.string().nullable().optional(),
      /** Vilkår for når feltet gjelder, men kan stå tomt. */
      valgfriNar: z.string().nullable().optional(),
      verdier: z
        .array(
          z
            .object({ verdi: normalisertResultatverdiSchema, etikett: z.string() })
            .transform(({ verdi, etikett }) => ({
              verdi,
              etikett: verdi === "ORIENTERINGSNOTAT" ? "Orienteringsnotat" : etikett,
            })),
        )
        .default([]),
    }),
  ),
});

export type TillatteHandlingerResponse = z.infer<typeof tillatteHandlingerResponseSchema>;

type Visningsnavn = (navIdent: string, navn: string) => string;

function lagSaksbehandlerSchema(visningsnavn?: Visningsnavn) {
  const schema = z.object({
    navIdent: z.string(),
    navn: z.string(),
    enhet: z.string().nullable(),
    enhetId: z.string().nullable().optional(),
  });
  return visningsnavn
    ? schema.transform((saksbehandler) => ({
        ...saksbehandler,
        navn: visningsnavn(saksbehandler.navIdent, saksbehandler.navn),
      }))
    : schema;
}

function lagSaksbehandlereSchema(visningsnavn?: Visningsnavn) {
  const saksbehandlerSchema = lagSaksbehandlerSchema(visningsnavn);
  return z
    .object({
      eier: saksbehandlerSchema.nullable().optional(),
      ansvarlig: saksbehandlerSchema.nullable().optional(),
      deltMed: z.array(saksbehandlerSchema),
      opprettetAv: saksbehandlerSchema,
    })
    .transform(({ eier, ansvarlig, ...rest }) => ({
      ...rest,
      eier: eier ?? ansvarlig ?? null,
    }));
}

const kontrollsakYtelseSchema = z.object({
  id: z.string().uuid().optional(),
  type: z.string(),
  periodeFra: z.string().nullable(),
  periodeTil: z.string().nullable(),
  belop: z.number().nullable(),
  endeligBelop: z.number().nullable(),
});

const kontrollsakSaksbehandlerSchema = z.object({
  navIdent: z.string(),
  navn: z.string(),
  enhet: z.string().nullable(),
  kontrollEnhetId: z.string().nullable().optional(),
  erEkstraSaksbehandler: z.boolean().optional(),
});

export const oppgaveKortSchema = z.object({
  oppgaveId: z.number(),
  status: z.string(),
  tema: z.string().nullable(),
  oppgavetype: z.string().nullable(),
  tildeltEnhetsnr: z.string().nullable(),
  tilordnetRessurs: z.string().nullable(),
  aktivDato: z.string().nullable(),
  fristDato: z.string().nullable(),
  sistEndret: z.string().nullable(),
  opprettet: z.string(),
});

export const dokumentNodeSchema = z.object({
  id: z.string(),
  tittel: z.string(),
  opprettetAv: z.string(),
  opprettetDato: z.string(),
  endretAv: z.string(),
  endretDato: z.string(),
  låsAv: z.string().nullable(),
  arkivert: z.string().nullish(),
  arkivertAv: z.string().nullish(),
  arkivertJournalpostId: z.string().nullish(),
  mappe: z.string().nullish(),
});

const historiskIdentSchema = z.object({
  personIdent: z.string(),
  type: z.string(),
  historisk: z.boolean(),
});

const kontrollobjektSchema = z.object({
  personIdent: z.string(),
  gjeldendePersonIdent: z.string().nullable().default(null),
  navn: z.string(),
  historiskeIdenter: z.array(historiskIdentSchema).default([]),
  arbeidsgivere: z.array(z.object({ organisasjonsnummer: z.string() })).default([]),
  adresseskjermet: z.boolean().default(false),
});

const kontrollsakTilgangSchema = z.object({
  harTilgangTilKontrollobjekt: z.boolean().default(true),
  kanSeHistorikk: z.boolean().default(true),
  kanSeRelaterteSaker: z.boolean().default(true),
  kanTildeleSak: z.boolean().default(true),
  kanSeArkiv: z.boolean().default(false),
  kanSeFiler: z.boolean().default(false),
  erLederForSakensEnhet: z.boolean().default(false),
  ledetEnheter: z.array(z.string()).default([]),
});

/**
 * Normaliserer input til ny backend-kontrakt med kontrollobjekt.
 * Støtter også det gamle flate formatet (personIdent/personNavn på rotnivå)
 * for bakoverkompatibilitet med mock-data.
 */
function normaliserKontrollsakInput(input: unknown): unknown {
  if (
    input &&
    typeof input === "object" &&
    !("kontrollobjekt" in input) &&
    "personIdent" in input
  ) {
    const obj = input as Record<string, unknown>;
    return {
      ...obj,
      kontrollobjekt: {
        personIdent: obj.personIdent,
        navn: obj.personNavn ?? obj.navn ?? "Ukjent navn",
        adresseskjermet: obj.adresseskjermet,
      },
    };
  }
  return input;
}

export function lagKontrollsakResponseSchema(visningsnavn?: Visningsnavn) {
  return z
    .preprocess(
      normaliserKontrollsakInput,
      z.object({
        id: z.number(),
        kontrollobjekt: kontrollobjektSchema,
        saksbehandlere: lagSaksbehandlereSchema(visningsnavn),
        steg: kontrollsakStegSchema,
        status: kontrollsakStatusSchema.nullable(),
        statusFørBero: kontrollsakStatusSchema.nullable().optional(),
        resultat: resultatResponseSchema.nullable().optional(),
        kategori: kontrollsakKategoriSchema,
        kilde: kontrollsakKildeSchema,
        misbruktype: z.array(kontrollsakMisbrukstypeSchema),
        prioritet: kontrollsakPrioritetSchema,
        ytelser: z.array(kontrollsakYtelseSchema),
        merking: z.array(z.string()).default([]),
        oppgaver: z.array(oppgaveKortSchema).default([]),
        kobledeSaker: z.array(z.number()).default([]),
        dokumenter: z.array(dokumentNodeSchema).default([]),
        tilgang: kontrollsakTilgangSchema.optional(),
        opprettet: z.string(),
        oppdatert: z.string().nullable(),
        visLiggetidVarsel: z.preprocess(
          (value) => (value === undefined ? false : value),
          z.boolean().optional(),
        ),
        avsluttetTidspunkt: z.string().nullable().optional(),
        filerTilgjengeligTil: z.string().nullable().optional(),
        legacyPid: z.string().nullable().optional(),
        legacyKilde: z.string().nullable().optional(),
        enhet: z.string().nullable().optional(),
      }),
    )
    .transform(({ kontrollobjekt, ...sak }) => ({
      ...sak,
      personIdent: kontrollobjekt.personIdent,
      gjeldendePersonIdent: kontrollobjekt.gjeldendePersonIdent,
      historiskeIdenter: kontrollobjekt.historiskeIdenter,
      personNavn: kontrollobjekt.navn,
      arbeidsgivere: kontrollobjekt.arbeidsgivere.map((a) => a.organisasjonsnummer),
      adresseskjermet: kontrollobjekt.adresseskjermet,
      ...(sak.tilgang ? { tilgang: sak.tilgang } : {}),
    }));
}

export const kontrollsakResponseSchema = lagKontrollsakResponseSchema();

export type KontrollsakResponse = z.infer<typeof kontrollsakResponseSchema>;

export function lagKontrollsakPageResponseSchema(visningsnavn?: Visningsnavn) {
  return z.object({
    items: z.array(lagKontrollsakResponseSchema(visningsnavn)),
    page: z.number(),
    size: z.number(),
    totalItems: z.number(),
    totalPages: z.number(),
  });
}

export const kontrollsakPageResponseSchema = lagKontrollsakPageResponseSchema();

export function normaliserHistoriskHendelseInput(input: unknown): unknown {
  if (!input || typeof input !== "object") {
    return input;
  }

  const hendelse = input as Record<string, unknown>;
  return {
    ...hendelse,
    steg: hendelse.steg === "HENLAGT" ? "AVSLUTTET" : hendelse.steg,
  };
}

export const kontrollsakHendelseResponseObjectSchema = z.object({
  hendelseId: z.string().uuid(),
  tidspunkt: z.string(),
  hendelsesType: z.string(),
  sakId: z.number().nullable().optional(),
  kategori: kontrollsakKategoriSchema.nullable().optional(),
  prioritet: kontrollsakPrioritetSchema.nullable().optional(),
  steg: kontrollsakStegSchema.nullable().optional(),
  ytelseTyper: z.array(z.string()).default([]),
  kilde: kontrollsakKildeSchema.nullable().optional(),
  status: kontrollsakStatusSchema.nullable().optional(),
  beskrivelse: z.string().nullable().optional(),
  tittel: z.string().nullable().optional(),
  opprettetAvNavn: z.string().nullable().optional(),
  opprettetVedSaksopprettelse: z.boolean().optional(),
  berortSaksbehandlerNavn: z.string().nullable().optional(),
  kobletSakId: z.number().nullable().optional(),
  oppgaveId: z.string().nullable().optional(),
  oppgaveEndringTekst: z.string().nullable().optional(),
  fraEnhetNavn: z.string().nullable().optional(),
  fraSaksbehandlerNavn: z.string().nullable().optional(),
  tilEnhetNavn: z.string().nullable().optional(),
  tilSaksbehandlerNavn: z.string().nullable().optional(),
  delAvFlytting: z.boolean().nullable().optional(),
  oppgaveTema: z.string().nullable().optional(),
  tilknyttetJournalpostId: z.string().nullable().optional(),
  /** ISO-dato. Bare satt for MIGRERING_ALLEREDE_FLYTTET når Access hadde en opprettet-dato. */
  opprettetIAccess: z.string().nullable().optional(),
  /** Hendelsen er korrigert av Team Holmes og telles ikke i statistikken. */
  korrigert: z.boolean().optional(),
  /** Bare satt for SAK_STEG_KORRIGERT. Det nye steget står i `steg`. */
  korrigertFraSteg: kontrollsakStegSchema.nullable().optional(),
  korrigeringBegrunnelse: z.string().nullable().optional(),
});

export const kontrollsakHendelseResponseSchema = z.preprocess(
  normaliserHistoriskHendelseInput,
  kontrollsakHendelseResponseObjectSchema,
);

export type KontrollsakYtelse = z.infer<typeof kontrollsakYtelseSchema>;
export type KontrollsakSaksbehandler = z.infer<typeof kontrollsakSaksbehandlerSchema>;
export type KontrollsakPageResponse = z.infer<typeof kontrollsakPageResponseSchema>;
export type KontrollsakSteg = z.infer<typeof kontrollsakStegSchema>;
export type KontrollsakStatus = z.infer<typeof kontrollsakStatusSchema>;
export type KontrollsakKategori = z.infer<typeof kontrollsakKategoriSchema>;
export type KontrollsakKilde = z.infer<typeof kontrollsakKildeSchema>;
export type KontrollsakMisbrukstype = z.infer<typeof kontrollsakMisbrukstypeSchema>;

// --- Henleggelsesnotater ---

/** Maks lengde på notattekst. Samme grense som i watson-admin-api. */
export const HENLEGGELSESNOTAT_MAKS_LENGDE = 10_000;

const henleggelsesnotattypeSchema = z.enum(["HENLEGGELSESNOTAT", "ORIENTERINGSNOTAT"]);
export type Henleggelsesnotattype = z.infer<typeof henleggelsesnotattypeSchema>;

const henleggelsesnotatUtfallSchema = z.enum([
  "JOURNALFORT",
  "ALLEREDE_JOURNALFORT",
  "REGISTRERT_UTEN_TEKST",
  "FEILET",
]);

/** Notatene fra skjemaet. Validert på serveren før de sendes til backend. */
export const registrerHenleggelsesnotaterRequestSchema = z.object({
  notater: z
    .array(
      z.object({
        notattype: henleggelsesnotattypeSchema,
        tekst: z
          .string()
          .max(HENLEGGELSESNOTAT_MAKS_LENGDE, "Notatet kan ha maks 10 000 tegn")
          .nullable(),
      }),
    )
    .min(1, "Velg minst ett notat")
    .max(2, "Du kan registrere maks to notater")
    .refine(
      (notater) => new Set(notater.map((notat) => notat.notattype)).size === notater.length,
      "Hver notattype kan bare registreres én gang",
    ),
});
type RegistrerHenleggelsesnotaterRequest = z.infer<
  typeof registrerHenleggelsesnotaterRequestSchema
>;
export type Henleggelsesnotat = RegistrerHenleggelsesnotaterRequest["notater"][number];

export const registrerHenleggelsesnotaterResponseSchema = z.object({
  notater: z.array(
    z.object({
      notattype: henleggelsesnotattypeSchema,
      utfall: henleggelsesnotatUtfallSchema,
      journalpostId: z.string().nullable(),
    }),
  ),
});
type RegistrerHenleggelsesnotaterResponse = z.infer<
  typeof registrerHenleggelsesnotaterResponseSchema
>;
export type HenleggelsesnotatResultat = RegistrerHenleggelsesnotaterResponse["notater"][number];

export const registrerteHenleggelsesnotaterResponseSchema = z.object({
  notater: z.array(
    z.object({
      notattype: henleggelsesnotattypeSchema,
      journalpostId: z.string().nullable(),
      registrertTidspunkt: z.string(),
    }),
  ),
});
export type RegistrertHenleggelsesnotat = z.infer<
  typeof registrerteHenleggelsesnotaterResponseSchema
>["notater"][number];
