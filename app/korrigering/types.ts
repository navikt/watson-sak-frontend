import { z } from "zod";

/** Steg en sak kan korrigeres til. Backend tilbyr aldri OPPRETTET eller AVSLUTTET som målsteg. */
const korrigeringStegSchema = z.enum([
  "OPPRETTET",
  "UTREDNING",
  "FORVALTNING",
  "STRAFFERETTSLIG_VURDERING",
  "POLITI",
  "AVSLUTTET",
]);

const statusSchema = z.enum([
  "AKTIV",
  "VENTER_PA_INFORMASJON",
  "VENTER_PA_VEDTAK",
  "VENTER_PA_RESULTAT",
  "PAAKLAGET",
  "I_BERO",
]);

export const korrigeringsgrunnlagSchema = z.object({
  sakId: z.number(),
  steg: korrigeringStegSchema,
  status: statusSchema.nullable(),
  versjon: z.number(),
  muligeMalsteg: z.array(korrigeringStegSchema),
  sperre: z.string().nullable(),
});

const resultatfeltSchema = z.enum([
  "UTREDNINGSRESULTAT",
  "FORVALTNINGSRESULTAT",
  "STRAFFERETTSLIG_VURDERING",
  "POLITIRESULTAT",
  "ENDELIG_UTFALL",
  "VEDTATT_BELOP",
]);

export const korrigeringSchema = z.object({
  sakId: z.number(),
  fraSteg: korrigeringStegSchema,
  tilSteg: korrigeringStegSchema,
  nyStatus: statusSchema.nullable(),
  korrigerteHendelser: z.array(
    z.object({
      hendelseId: z.string(),
      hendelsestype: z.string(),
      tidspunkt: z.string(),
      gammeltSteg: korrigeringStegSchema.nullable(),
      nyttSteg: korrigeringStegSchema.nullable(),
    }),
  ),
  nullstilteResultater: z.array(resultatfeltSchema),
  korrigeringHendelseId: z.string().nullable().optional(),
});

export type KorrigeringSteg = z.infer<typeof korrigeringStegSchema>;
export type Korrigeringsgrunnlag = z.infer<typeof korrigeringsgrunnlagSchema>;
export type Korrigering = z.infer<typeof korrigeringSchema>;
export type Resultatfelt = z.infer<typeof resultatfeltSchema>;

const NAV_IDENT_MØNSTER = /^[A-Z]\d{6}$/;
export const BEGRUNNELSE_MAKS_LENGDE = 2000;
export const REFERANSE_MAKS_LENGDE = 500;

/** Skjemaet Team Holmes fyller ut. Samme grenser som i watson-admin-api. */
export const korrigeringsskjemaSchema = z.object({
  sakId: z.coerce.number().int().positive(),
  versjon: z.coerce.number().int().nonnegative(),
  tilSteg: korrigeringStegSchema,
  begrunnelse: z
    .string()
    .trim()
    .min(1, "Du må skrive en begrunnelse")
    .max(
      BEGRUNNELSE_MAKS_LENGDE,
      `Begrunnelsen kan ikke være lengre enn ${BEGRUNNELSE_MAKS_LENGDE} tegn`,
    ),
  referanse: z
    .string()
    .trim()
    .min(1, "Du må oppgi en referanse til henvendelsen")
    .max(
      REFERANSE_MAKS_LENGDE,
      `Referansen kan ikke være lengre enn ${REFERANSE_MAKS_LENGDE} tegn`,
    ),
  meldtAvNavIdent: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      NAV_IDENT_MØNSTER,
      "NAV-identen må være en bokstav og seks siffer, for eksempel Z123456",
    ),
});

export type Korrigeringsskjema = z.infer<typeof korrigeringsskjemaSchema>;

/** Svar fra action-en til skjemaet. */
export type KorrigeringActionData =
  | { type: "forhandsvisning"; forhandsvisning: Korrigering; versjon: number }
  | { type: "korrigert"; korrigering: Korrigering }
  | { type: "valideringsfeil"; feil: Partial<Record<keyof Korrigeringsskjema, string>> }
  | { type: "feil"; melding: string };
