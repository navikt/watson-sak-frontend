import { z } from "zod";
import {
  hentBackendApiUrl,
  miljøVerdier,
  skalBrukeMockdataForMiljø,
} from "~/config/backend-config";
import { logger } from "~/logging/logging";

const valgfriIkkeTomStreng = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .describe("The mode the app is running in"),
    ENVIRONMENT: z.enum(miljøVerdier).describe("The environment the app is running in"),
    CLUSTER: z.string().describe("The cluster the app is running in"),
    FARO_URL: z.string().describe("The URL of the Faro instance"),
    UMAMI_SITE_ID: z.string().describe("The ID of the Umami instance"),
    IDENT_SESSION_SECRET: z.string().describe("The secret for the ident session"),

    DEVELOPMENT_OAUTH_TOKEN: z
      .string()
      .optional()
      .describe("The OAuth token for the development environment. Is not set in production."),
    BRUKERPROFIL: z
      .enum([
        "saksbehandler-analyse",
        "leder-analyse",
        "leder-øst",
        "leder-vest",
        "saksbehandler-øst-1",
        "saksbehandler-øst-2",
        "saksbehandler-tipsmottak",
        "leder-tipsmottak",
        "saksbehandler-vest-1",
        "saksbehandler-vest-2",
        "holmes",
      ])
      .default("saksbehandler-analyse")
      .describe(
        "Hvilken brukerprofil som logges inn som lokalt. 'saksbehandler-analyse' (default) gir " +
          "standard mockbruker (Bjarte Byråkratsen) i enhet Analyse. 'leder-analyse'/'leder-øst'/'leder-vest' " +
          "gir tilgang til lederoversikten for hhv. enhet Analyse, Øst og Vest, mens " +
          "'saksbehandler-øst-*'/'saksbehandler-vest-*' logger inn som en navngitt saksbehandler under " +
          "den enheten — nyttig for å teste overføring av saker mellom saksbehandlere og enheter " +
          "lokalt. I local-mock styrer denne hvilken mock-bruker som returneres. I local-backend " +
          "brukes den til å be mock-oauth2-server om et token for samme profil (se watson-developer), " +
          "slik at man får reelle data fra backenden for den valgte brukeren.",
      ),
    WATSON_ADMIN_API_URL: z
      .string()
      .optional()
      .describe("Base-URL for Watson Admin API. Optional outside dev deployments."),
    WATSON_SOK_URL: z
      .string()
      .optional()
      .describe("Base-URL for Watson Søk. Optional outside dev deployments."),
    LUMI_API_HOST: valgfriIkkeTomStreng(z.string().url()).describe(
      "Base-URL for Lumi API eller Lumi submission proxy",
    ),
    LUMI_AUDIENCE: valgfriIkkeTomStreng(z.string().min(1)).describe("Entra ID audience for Lumi"),
    LUMI_FEEDBACK_PATH: valgfriIkkeTomStreng(z.string().startsWith("/")).describe(
      "Sti for innsending av Lumi-tilbakemeldinger",
    ),
    APP_ORIGINS: valgfriIkkeTomStreng(z.string()).describe(
      "Kommaseparerte origins appen nås på (f.eks. https://watson-sak.intern.nav.no). Brukes til CSRF-sjekk.",
    ),
    UNLEASH_SERVER_API_ENV: z
      .enum(["development", "production"])
      .describe("The environment of the Unleash instance")
      .default("development"),
    UNLEASH_SERVER_API_TYPE: z
      .string()
      .describe("What kind of client is being used?")
      .default("CLIENT"),
    UNLEASH_SERVER_API_TOKEN: z
      .string()
      .describe("Unique API token for the Unleash client")
      .optional(),
    UNLEASH_SERVER_API_PROJECTS: z
      .string()
      .describe("The Unleash project to use")
      .default("default"),
    UNLEASH_SERVER_API_URL: z
      .string()
      .describe("The URL of the Unleash instance")
      .default("https://holmes-unleash-api.nav.cloud.nais.io"),
    APP_VERSION: z.string().describe("The version of the app").default("ukjent"),
  })
  .superRefine((verdier, ctx) => {
    if (verdier.ENVIRONMENT === "dev" || verdier.ENVIRONMENT === "prod") {
      const lumiFelter = [
        "LUMI_API_HOST",
        "LUMI_AUDIENCE",
        "LUMI_FEEDBACK_PATH",
        "APP_ORIGINS",
      ] as const;
      for (const felt of lumiFelter) {
        if (!verdier[felt]) {
          ctx.addIssue({
            code: "custom",
            path: [felt],
            message: `${felt} må være satt i ${verdier.ENVIRONMENT}`,
          });
        }
      }
    }
  });

const envResult = envSchema.safeParse(process.env);

if (!envResult.success) {
  logger.error("Mangler eller er ugyldige miljøvariabler", {
    error: envResult.error,
  });
  throw new Error("Invalid environment variables. Check console for more information.");
}

export const env = envResult.data;

export const BACKEND_API_URL = hentBackendApiUrl(env.ENVIRONMENT, env.WATSON_ADMIN_API_URL);

export const isProd = env.NODE_ENV === "production";
export const isDev = env.NODE_ENV === "development";

export const SPORING_SCRIPT_URL = env.ENVIRONMENT.startsWith("local")
  ? null
  : env.ENVIRONMENT === "prod"
    ? "https://cdn.nav.no/team-researchops/sporing/sporing.js"
    : "https://cdn.nav.no/team-researchops/sporing/sporing-dev.js";

export const skalBrukeMockdata = skalBrukeMockdataForMiljø(env.ENVIRONMENT);
