import { z } from "zod";
import { MAKS_BELØP } from "~/utils/number-utils";

/** Maks lengde på det interne notatet ved opprettelse fra migrering. Håndheves også i retry-ruten. */
export const NOTAT_MAKS_TEGN = 4000;

/**
 * conform sin parseWithZod normaliserer tomme skjemafelt (f.eks. et <select>
 * uten valgt verdi) til `undefined` før Zod validerer. For påkrevde
 * strengfelt uten `.optional()` treffer dette Zods innebygde
 * "invalid_type"-feil ("Invalid input: expected string, received undefined")
 * FØR vår egen `.min(1, "...")`-melding rekker å kjøre, og saksbehandler ser en
 * teknisk Zod-melding i stedet for en forståelig feilmelding.
 *
 * Løsningen — samme mønster som ellers i appen (se f.eks. OpprettOppgaveModal,
 * EndreStatusModal) — er å sette meldingen via `error`-opsjonen på selve
 * `z.string()`-skjemaet. Da dekker den både "feil type" (mangler verdi) og
 * `.min(1, ...)` (tom streng), slik at meldingen alltid blir den samme uansett
 * hvordan det tomme feltet kommer inn.
 */
function påkrevdTekst(melding: string) {
  return z.string({ error: melding }).min(1, melding);
}

function normaliserDato(dato: string) {
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(dato)) {
    const [dag, måned, år] = dato.split(".");
    return `${år}-${måned}-${dag}`;
  }

  return dato;
}

function erGyldigIsoDato(dato: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dato)) {
    return false;
  }

  const [år, måned, dag] = dato.split("-").map(Number);
  const normalisert = new Date(Date.UTC(år, måned - 1, dag));

  return (
    !Number.isNaN(normalisert.getTime()) &&
    normalisert.getUTCFullYear() === år &&
    normalisert.getUTCMonth() === måned - 1 &&
    normalisert.getUTCDate() === dag
  );
}

function dagensDato() {
  return new Date().toISOString().slice(0, 10);
}

function lagValgfrittDatofelt() {
  return z
    .string()
    .optional()
    .transform((dato) => (dato ? normaliserDato(dato) : undefined))
    .refine((dato) => dato === undefined || erGyldigIsoDato(dato), "Ugyldig dato")
    .refine(
      (dato) => dato === undefined || dato <= dagensDato(),
      "Datoen kan ikke være frem i tid",
    );
}

export const MERKING_MAKS_TEGN = 30;

/**
 * Feilene rapporteres på `merking`, ikke på enkeltmerket (`merking.0`), fordi merkingfeltene
 * og feiloppsummeringen bare kjenner feltet som helhet.
 */
const merkingSchema = z
  .array(z.string().trim())
  .superRefine((merker, ctx) => {
    if (merker.some((merke) => merke.length === 0)) {
      ctx.addIssue({ code: "custom", message: "Merking kan ikke være tom" });
    } else if (merker.some((merke) => merke.length > MERKING_MAKS_TEGN)) {
      ctx.addIssue({
        code: "custom",
        message: `Merking kan ikke være lengre enn ${MERKING_MAKS_TEGN} tegn`,
      });
    }
  })
  .optional()
  .default([]);

const arbeidsgivereSchema = z
  .array(z.string())
  .refine((numre) => numre.every((nummer) => /^\d{9}$/.test(nummer)), {
    message: "Organisasjonsnummer må bestå av 9 siffer. Skill flere med komma.",
  })
  .max(10, "Maks 10 arbeidsgivere")
  .optional()
  .default([]);

const valgfrittBeløpSchema = z.preprocess(
  (verdi) => {
    if (verdi === "" || verdi === null || verdi === undefined) return undefined;
    const tall = Number(verdi);
    return Number.isFinite(tall) ? tall : verdi;
  },
  z
    .number({ message: "Antatt beløp må være et gyldig tall" })
    .positive("Antatt beløp må være et positivt tall")
    .max(MAKS_BELØP, "Antatt beløp kan ikke være større enn 1 000 000 000")
    .optional(),
);

const valgfrittEndeligBeløpSchema = z.preprocess(
  (verdi) => {
    if (verdi === "" || verdi === null || verdi === undefined) return undefined;
    const tall = Number(verdi);
    return Number.isFinite(tall) ? tall : verdi;
  },
  z
    .number({ message: "Endelig beløp må være et gyldig tall" })
    .positive("Endelig beløp må være et positivt tall")
    .max(MAKS_BELØP, "Endelig beløp kan ikke være større enn 1 000 000 000")
    .optional(),
);

const ytelseRadSchema = z
  .object({
    type: z
      .string()
      .optional()
      .transform((verdi) => (verdi && verdi.trim() !== "" ? verdi : undefined)),
    fraDato: lagValgfrittDatofelt(),
    tilDato: lagValgfrittDatofelt(),
    beløp: valgfrittBeløpSchema,
    endeligBeløp: valgfrittEndeligBeløpSchema,
  })
  .refine(({ fraDato, tilDato }) => !fraDato || !tilDato || fraDato <= tilDato, {
    message: "Til dato må være lik eller etter fra dato",
    path: ["tilDato"],
  });

function erUtfyltYtelseRad(rad: {
  type?: string;
  fraDato?: string;
  tilDato?: string;
  beløp?: number;
  endeligBeløp?: number;
}) {
  return Boolean(
    rad.type ??
    rad.fraDato ??
    rad.tilDato ??
    (rad.beløp !== undefined || rad.endeligBeløp !== undefined),
  );
}

export const opprettSakSchema = z
  .object({
    personIdent: påkrevdTekst("Fødsels- eller d-nummer er påkrevd").regex(
      /^\d{11}$/,
      "Fødsels- eller d-nummer må bestå av 11 siffer",
    ),
    kategori: påkrevdTekst("Velg kategori"),
    kilde: påkrevdTekst("Velg kilde"),
    misbruktype: z
      .array(z.string().trim().min(1, "Misbruktype kan ikke være tom"))
      .optional()
      .default([]),
    merking: merkingSchema,
    enhet: påkrevdTekst("Velg enhet"),
    arbeidsgivere: arbeidsgivereSchema,
    ytelser: z.array(ytelseRadSchema).optional().default([]),
    /**
     * Fylles ut av `forhåndsutfyll.api.ts` når saken opprettes fra
     * migreringsveilederen. Backend krever begge felt satt sammen (eller
     * ingen av dem) og kobler dem mot samme migreringskandidat på nytt før
     * opprettelse — se `KontrollsakService.validerLegacyMigrering`.
     */
    legacyPid: z
      .string()
      .regex(/^[0-9]{1,12}$/, "Ugyldig legacyPid")
      .optional(),
    legacyKilde: z.enum(["UTREDNING", "SV", "NKA_DAGPENGER", "NKA_AAP"]).optional(),
    /**
     * Internt notat om opprettelsen. Bare vist og brukt når skjemaet åpnes fra
     * migreringsveilederen (`legacyPid`/`legacyKilde` satt) — se
     * `docs/plans/migrering-avklaringer.md`. Lagres som et vanlig dokument på
     * saken, ikke i migreringstabellen.
     */
    notat: z
      .string()
      .trim()
      .max(NOTAT_MAKS_TEGN, `Notatet kan ikke være lengre enn ${NOTAT_MAKS_TEGN} tegn`)
      .optional(),
  })
  .transform((data) => ({
    ...data,
    ytelser: data.ytelser.filter(erUtfyltYtelseRad),
  }));

export const redigerSaksinformasjonSchema = z
  .object({
    kategori: påkrevdTekst("Velg kategori"),
    kilde: påkrevdTekst("Velg kilde"),
    misbruktype: z
      .array(z.string().trim().min(1, "Misbruktype kan ikke være tom"))
      .optional()
      .default([]),
    merking: merkingSchema,
    arbeidsgivere: arbeidsgivereSchema,
    ytelser: z.array(ytelseRadSchema).optional().default([]),
  })
  .transform((data) => ({
    ...data,
    ytelser: data.ytelser.filter(erUtfyltYtelseRad),
  }));

export type OpprettSakSkjema = z.infer<typeof opprettSakSchema>;
