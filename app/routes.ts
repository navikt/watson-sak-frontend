import { layout, route, type RouteConfig as RouteConfigType } from "@react-router/dev/routes";
import { RouteConfig } from "./routeConfig";

export default [
  // App routes
  layout("layout/AppLayout.tsx", [
    route(RouteConfig.INDEX, "landingsside/LandingSide.route.tsx"),
    route(RouteConfig.FORDELING, "fordeling/FordelingSide.route.tsx"),
    route(RouteConfig.SAKER_DETALJ, "saker/SakDetaljSide.route.tsx"),
    route(RouteConfig.SAKER_DOKUMENT, "saker/filer/dokument/DokumentSide.route.tsx"),
    route(RouteConfig.MINE_SAKER, "mine-saker/MineSakerSide.route.tsx"),
    route(RouteConfig.ALLE_SAKER, "alle-saker/AlleSakerSide.route.tsx"),
    route(RouteConfig.MIGRERING, "migrering/MigreringSide.route.tsx"),
    route(RouteConfig.REGISTRER_SAK, "registrer-sak/RegistrerSakSide.route.tsx"),
    route(RouteConfig.PERSONVERN, "personvern/PersonvernSide.route.tsx"),
    route(RouteConfig.SØK, "søk/SøkSide.route.tsx"),
    route(RouteConfig.VARSLER, "varsler/VarslerSide.route.tsx"),
    route(RouteConfig.STATISTIKK, "statistikk/StatistikkSide.route.tsx"),
    route(RouteConfig.KORRIGERING, "korrigering/KorrigeringSide.route.tsx"),
  ]),

  // API routes
  route(RouteConfig.API.HEALTH, "monitorering/helsesjekk/api.ts"),
  route(RouteConfig.API.LOGGED_IN_USER, "admin/innlogget-bruker/api.ts"),
  route(RouteConfig.API.PREFERENCES, "preferanser/api.ts"),
  route(RouteConfig.API.VERSION, "versjonsvarsling/api.ts"),
  route(RouteConfig.API.RESET_MOCK_DATA, "testing/reset-api.ts"),
  route(RouteConfig.API.PERSON_OPPSLAG, "registrer-sak/person-oppslag.api.ts"),
  route(RouteConfig.API.FORHÅNDSUTFYLL_REGISTRER_SAK, "registrer-sak/forhåndsutfyll.api.ts"),
  route(RouteConfig.API.SAK_DOKUMENTER, "saker/filer/dokument/dokumenter.api.ts"),
  route(RouteConfig.API.SAK_DOKUMENT_HISTORIKK, "saker/filer/dokument/dokumenthistorikk.api.ts"),
  route(RouteConfig.API.SAK_DOKUMENT_LAGRE, "saker/filer/dokument/dokument-lagring.api.ts"),
  route(
    RouteConfig.API.SAK_DOKUMENT_KOMMENTARER,
    "saker/filer/dokument/kommentarer/kommentarer.api.ts",
  ),
  route(RouteConfig.API.PDF_FORHÅNDSVISNING, "saker/filer/dokument/pdf-forhandsvisning.api.ts"),
  route(RouteConfig.API.SAK_FILER, "saker/filer/filer.api.ts"),
  route(RouteConfig.API.SAK_FIL_PDF, "saker/filer/fil-pdf.api.ts"),
  route(RouteConfig.API.SAK_FIL, "saker/filer/fil.api.ts"),
  route(RouteConfig.API.SAK_MAPPER, "saker/filer/mapper/mapper.api.ts"),
  route(RouteConfig.API.SAK_ARKIV_JOURNALPOSTER, "saker/arkiv/journalposter.api.ts"),
  route(RouteConfig.API.OPPGAVEKODEVERK, "saker/handlinger/oppgavekodeverk.api.ts"),
  route(RouteConfig.API.VARSLER_ULESTE, "varsler/uleste.api.ts"),
  route(RouteConfig.API.MARKER_VARSEL_LEST, "varsler/marker-lest.api.ts"),
  route(RouteConfig.API.LUMI_FEEDBACK, "tilbakemelding/feedback.api.ts"),

  // Well-known routes
  route(RouteConfig.WELL_KNOWN.SECURITY_TXT, "sikkerhet/well-known/api.ts"),

  // Fallback 404 route
  route("*", "feilhåndtering/404.route.tsx"),
] satisfies RouteConfigType;
