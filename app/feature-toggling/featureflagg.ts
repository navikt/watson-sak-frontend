/** De forskjellige feature-flaggene som kan benyttes */
export enum FeatureFlagg {
  STATUSMELDING = "statusmelding",
  TILFELDIG_SAK_I_DEV = "watson-sak-tilfeldig-sak-i-dev",
  TILFELDIG_SAK_I_DEMO = "watson-sak-tilfeldig-sak-i-demo",
  LUMI_UNDERSOKELSE = "watson-sak-lumi-undersokelse",
  /** Korrigering av stegbytter for Team Holmes (TH-226). Samme flagg brukes i watson-admin-api. */
  KORRIGERING = "watson-sak-korrigering",
  /** De fem nye innhentings- og purrebrevene (TH-197), til produktleder har godkjent dem. */
  NYE_INNHENTINGSMALER = "watson-sak-nye-innhentingsmaler",
}
