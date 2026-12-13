import z from "zod";

export const SaksbehandlerInfoSchema = z.object({
  navIdent: z.string(),
  navn: z.string(),
  enhet: z.string().nullable(),
  enhetId: z.string().nullable(),
  erLeder: z.boolean(),
  erLesebruker: z.boolean(),
  /** Med i Holmes-gruppen og kan korrigere stegbytter. Eldre backend sender ikke feltet. */
  kanKorrigere: z.boolean().optional(),
  erOpplaeringsbruker: z.boolean().optional(),
});

export type SaksbehandlerInfo = z.infer<typeof SaksbehandlerInfoSchema>;
