/**
 * This file contains all the routes for the app. It should be used whenever you
 * want to link to a route, or specify it in the routes.ts file
 */
export const RouteConfig = {
  INDEX: "/",
  FORDELING: "/fordeling",
  SAKER_DETALJ: "/saker/:sakId",
  SAKER_DOKUMENT: "/saker/:sakId/dokumenter/:docId",
  MINE_SAKER: "/mine-saker",
  ALLE_SAKER: "/alle-saker",
  MIGRERING: "/migrering",
  REGISTRER_SAK: "/registrer-sak",
  PERSONVERN: "/personvern",
  SØK: "/søk",
  VARSLER: "/varsler",
  STATISTIKK: "/statistikk",
  KORRIGERING: "/admin/korrigering",

  WELL_KNOWN: {
    SECURITY_TXT: "/.well-known/security.txt",
  },

  API: {
    HEALTH: "/api/health",
    LOGGED_IN_USER: "/api/logged-in-user",
    VERSION: "/api/version",
    PREFERENCES: "/api/preferences",
    RESET_MOCK_DATA: "/api/reset-mock-data",
    PERSON_OPPSLAG: "/api/registrer-sak/person-oppslag",
    FORHÅNDSUTFYLL_REGISTRER_SAK: "/api/registrer-sak/forhåndsutfyll",
    SAK_DOKUMENTER: "/api/saker/:sakId/dokumenter",
    SAK_DOKUMENT_HISTORIKK: "/api/saker/:sakId/dokumenter/:docId/historikk",
    SAK_DOKUMENT_LAGRE: "/api/saker/:sakId/dokumenter/:docId/lagre",
    SAK_DOKUMENT_KOMMENTARER: "/api/saker/:sakId/dokumenter/:docId/kommentarer",
    SAK_FILER: "/api/saker/:sakId/filer",
    SAK_FIL: "/api/saker/:sakId/filer/:filId",
    SAK_FIL_PDF: "/api/saker/:sakId/filer/:filId/pdf",
    SAK_MAPPER: "/api/saker/:sakId/mapper",
    SAK_ARKIV_JOURNALPOSTER: "/api/saker/:sakId/arkiv/journalposter",
    OPPGAVEKODEVERK: "/api/kodeverk/oppgave/:tema",
    VARSLER_ULESTE: "/api/varsler/uleste",
    MARKER_VARSEL_LEST: "/api/varsler/lest",
    PDF_FORHÅNDSVISNING: "/api/saker/:sakId/dokumenter/:docId/forhandsvisning",
    LUMI_FEEDBACK: "/api/lumi/feedback",
  },
};
