/**
 * Kjente Lumi survey-ID-er som appen tillater innsending for via BFF-ruten `/api/lumi/feedback`.
 * Legg til nye survey-ID-er her samtidig som undersøkelsen registreres i `undersokelser.ts`.
 */
export const SURVEY_ID_PILOT = "watson-sak-pilot" as const;

export const REGISTRERTE_SURVEY_IDER: ReadonlySet<string> = new Set([SURVEY_ID_PILOT]);
