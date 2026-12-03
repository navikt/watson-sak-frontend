import { defineConfig, devices } from "@playwright/test";

// Kjør E2E mot en eksisterende lokal mockserver uten å starte enda en Vite-prosess.
const lokalBaseUrl = process.env.PLAYWRIGHT_BASE_URL;
if (lokalBaseUrl && !/^http:\/\/localhost:\d+$/.test(lokalBaseUrl)) {
  throw new Error("PLAYWRIGHT_BASE_URL må peke til en lokal utviklingsserver");
}

// Mock-brukeren velges med BRUKERPROFIL når serveren starter. Lederspesifikke tester (`*.leder.spec.ts`)
// kjører derfor mot en egen dev-server med lederprofil.
const lederBaseUrl = process.env.PLAYWRIGHT_LEDER_BASE_URL ?? "http://localhost:5175";
if (!/^http:\/\/localhost:\d+$/.test(lederBaseUrl)) {
  throw new Error("PLAYWRIGHT_LEDER_BASE_URL må peke til en lokal utviklingsserver");
}

/**
 * Lumi-undersøkelsen åpner seg automatisk på hovedmenysidene i mockmodus, der alle flagg er på.
 * Panelet ligger over innholdet og stjeler klikk og fokus i de andre testene, så vi starter
 * hver test med undersøkelsen markert som lukket. `tilbakemelding.spec.ts` nullstiller dette selv.
 */
function medLumiLukket(origin: string) {
  return {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          {
            name: "lumi-dismissed-watson-sak-pilot",
            value: JSON.stringify({
              version: 1,
              state: "dismissed",
              dismissedAt: "2026-01-01T00:00:00.000Z",
              resumeAt: null,
              hideCompletely: true,
            }),
          },
        ],
      },
    ],
  };
}

/**
 * Playwright-konfigurasjon for Watson Søk
 * Se https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: "./app",

  /* Kjør kun .spec.ts filer, ikke .test.ts filer (de er for Vitest) */
  testMatch: /.*\.spec\.(ts|tsx)$/,

  /* Kjør tester i filer parallelt */
  fullyParallel: true,

  /* Feil bygget på CI hvis du ved et uhell har lagt igjen test.only i kildekoden. */
  forbidOnly: !!process.env.CI,

  /* Prøv på nytt kun på CI */
  retries: process.env.CI ? 2 : 0,

  /* Deaktiver parallelle tester på CI. */
  workers: process.env.CI ? 1 : undefined,

  /* Testtimeout satt høyere enn standard for å gi rom til cookie-isolerte mock-sesjoner */
  timeout: 60_000,

  /* Reporter å bruke. Se https://playwright.dev/docs/test-reporters */
  reporter: "html",

  /* Delte innstillinger for alle prosjektene nedenfor. Se https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base-URL å bruke i handlinger som `await page.goto('/')`. */
    baseURL: lokalBaseUrl ?? "http://localhost:5174",

    /* Samle trace når feilende test prøves på nytt. Se https://playwright.dev/docs/trace-viewer */
    trace: "on-first-retry",

    /* Deaktiver CSS-animasjoner for å unngå flaky tester ved klikk på animerte elementer. */
    contextOptions: { reducedMotion: "reduce" },
  },

  /* Konfigurer prosjekter for hovednettlesere */
  projects: [
    {
      name: "chromium",
      testIgnore: /.*\.leder\.spec\.(ts|tsx)$/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: medLumiLukket(lokalBaseUrl ?? "http://localhost:5174"),
      },
    },
    ...(lokalBaseUrl && !process.env.PLAYWRIGHT_LEDER_BASE_URL
      ? []
      : [
          {
            name: "leder",
            testMatch: /.*\.leder\.spec\.(ts|tsx)$/,
            use: {
              ...devices["Desktop Chrome"],
              baseURL: lederBaseUrl,
              storageState: medLumiLukket(lederBaseUrl),
            },
          },
        ]),
  ],

  /* Kjør lokal dev-server før testene starter */
  webServer: [
    ...(lokalBaseUrl
      ? []
      : [
          {
            command:
              'WATSON_ADMIN_API_URL=http://localhost:8089 ENVIRONMENT=local-mock NODE_ENV=development npx concurrently -k -n mock,dev "node playwright.backend.mock.cjs" "pnpm run dev"',
            url: "http://localhost:5174",
            reuseExistingServer: false,
          },
        ]),
    ...(lokalBaseUrl || process.env.PLAYWRIGHT_LEDER_BASE_URL
      ? []
      : [
          {
            command:
              "WATSON_ADMIN_API_URL=http://localhost:8089 ENVIRONMENT=local-mock BRUKERPROFIL=leder-øst NODE_ENV=development pnpm run dev --port 5175 --strictPort",
            url: "http://localhost:5175",
            reuseExistingServer: false,
          },
        ]),
  ],
});
