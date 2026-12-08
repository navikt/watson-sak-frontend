import { expect, test } from "@playwright/test";
import { RouteConfig } from "~/routeConfig";

import { resetMockData } from "~/test/reset-mock-data";
import { sjekkTilgjengelighet } from "~/test/uu-util";

test.describe("Opprett sak", () => {
  test.beforeEach(async ({ page }) => {
    await resetMockData(page);
    await page.goto("/registrer-sak", { waitUntil: "networkidle" });
  });

  test("viser feilmelding ved ugyldig person", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("99999999999");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(page.getByText("Personen ble ikke funnet")).toBeVisible();
  });

  test("viser personinfo og skjema etter vellykket oppslag", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(
      page.getByLabel("Personinformasjon").getByText("Ola Testesen", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Grunnleggende saksinformasjon" }),
    ).toBeVisible();
  });

  test("fyller ut en tilfeldig sak uten å opprette den", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await page.getByRole("button", { name: "Fyll ut en tilfeldig sak" }).click();

    await expect(page.getByLabel("Kategori")).not.toHaveValue("");
    await expect(page.getByLabel("Kilde")).not.toHaveValue("");
    await expect(page.getByLabel("Enhet")).not.toHaveValue("");
    await expect(page.getByRole("button", { name: "Opprett sak" })).toBeVisible();
  });

  test("viser advarsel i personkortet om historisk ident og oppretter saken på gjeldende ident", async ({
    page,
  }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("10987654321");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(
      page
        .getByLabel("Personinformasjon")
        .getByText("Fødsels- eller d-nummeret du søkte med er historisk."),
    ).toBeVisible();
    await expect(
      page.getByLabel("Personinformasjon").getByText("Ola Testesen", { exact: true }),
    ).toBeVisible();

    // Skjult personIdent-input (brukes ved saksopprettelse) skal peke på gjeldende ident,
    // ikke den historiske identen det ble søkt med.
    await expect(page.locator('input[name="personIdent"]')).toHaveValue("12345678901");
  });

  test("viser advarsel om eksisterende sak", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(page.getByText("Det er allerede registrert en sak på personen")).toBeVisible();
    const seSakKnapp = page.getByRole("button", {
      name: "Se sak (åpnes i ny fane)",
    });
    await expect(seSakKnapp).toHaveAttribute("target", "_blank");
    await expect(seSakKnapp).toHaveAttribute("rel", "noopener noreferrer");
  });

  test("sperrer skjemaet for skjermet person uten tilgang til å opprette sak", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("44556677001");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(
      page.getByLabel("Personinformasjon").getByText("Skjermet Testesen", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Denne personen er skjermet.")).toBeVisible();
    await expect(page.getByText("Du kan ikke opprette sak på denne personen")).toBeVisible();

    // Skjemaet skal ikke rendres i det hele tatt — saksbehandler skal ikke kunne fylle
    // ut eller sende inn skjemaet, se RAILS-9.
    await expect(page.getByRole("heading", { name: "Grunnleggende saksinformasjon" })).toHaveCount(
      0,
    );
    await expect(page.getByRole("button", { name: "Opprett sak" })).toHaveCount(0);
  });

  test("viser ErrorSummary når påkrevde felter mangler", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(
      page.getByRole("heading", { name: "Grunnleggende saksinformasjon" }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Opprett sak" }).click();

    await expect(page.getByText("Du må rette disse feilene før du kan gå videre")).toBeVisible();
    await expect(page.getByRole("link", { name: "Velg enhet" })).toBeVisible();
  });

  // Feil på felt som sendes via skjult input (her organisasjonsnummer) kan ikke
  // få fokus av Conform, så uten egen fokushåndtering skjer det tilsynelatende
  // ingenting når saksbehandler trykker «Opprett sak» (TH-87).
  test("flytter fokus til ErrorSummary ved feil i felt med skjult input", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();
    await expect(
      page.getByRole("heading", { name: "Grunnleggende saksinformasjon" }),
    ).toBeVisible();

    await page.getByLabel("Kategori").selectOption({ index: 1 });
    await page.getByLabel("Kilde").selectOption({ index: 1 });
    await page.getByLabel("Enhet").selectOption({ index: 1 });
    await page.getByLabel("Organisasjonsnummer").fill("123");

    await page.getByRole("button", { name: "Opprett sak" }).click();

    const feiloppsummering = page.getByRole("heading", {
      name: "Du må rette disse feilene før du kan gå videre",
    });
    await expect(feiloppsummering).toBeFocused();
    await expect(feiloppsummering).toBeInViewport();
    await expect(
      page.getByRole("link", {
        name: "Organisasjonsnummer må bestå av 9 siffer. Skill flere med komma.",
      }),
    ).toBeVisible();
  });

  test("kan endre kategori etter valideringsfeil på kategori og kilde", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await page.getByRole("button", { name: "Opprett sak" }).click();
    await expect(page.getByRole("link", { name: "Velg kategori" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Velg kilde" })).toBeVisible();

    const kategori = page.getByLabel("Kategori");
    await kategori.selectOption({ index: 1 });

    await expect(kategori).not.toHaveValue("");
    await expect(page.getByRole("link", { name: "Velg kategori" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Velg kilde" })).toBeVisible();
  });

  test("kan legge til og fjerne ytelse-rader", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(page.getByRole("heading", { name: "Ytelser med mulig misbruk" })).toBeVisible();

    await page.getByRole("button", { name: "Legg til ytelse" }).click();
    await expect(page.getByLabel("Ytelse")).toHaveCount(2);

    await page.getByRole("button", { name: "Fjern rad 2" }).click();
    await expect(page.getByLabel("Ytelse")).toHaveCount(1);
  });

  test("Avbryt-knappen lenker til landingssiden", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Fødsels- eller d-nummer" }).fill("12345678901");
    await page.getByLabel("Søk etter person").getByRole("button", { name: "Søk" }).click();

    await expect(
      page.getByRole("heading", { name: "Grunnleggende saksinformasjon" }),
    ).toBeVisible();

    await expect(page.getByRole("button", { name: "Avbryt" })).toHaveAttribute("href", "/");
  });

  test("er UU-compliant", async ({ page }) => {
    await sjekkTilgjengelighet(page);
  });
});

test.describe("Access-flytting med identoppslag", () => {
  test.beforeEach(async ({ page }) => {
    await resetMockData(page);
  });

  test("historisk nummer viser gjeldende nummer og kan avbrytes i vanlig bekreftelse", async ({
    page,
  }) => {
    await page.request.post(RouteConfig.API.FORHÅNDSUTFYLL_REGISTRER_SAK, {
      form: { fnr: "10987654321", legacyPid: "100245", legacyKilde: "UTREDNING" },
      maxRedirects: 0,
    });
    let opprettKall = 0;
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        new URL(request.url()).pathname.startsWith(RouteConfig.REGISTRER_SAK)
      )
        opprettKall += 1;
    });
    await page.goto(RouteConfig.REGISTRER_SAK);

    await expect(page.getByRole("heading", { level: 1, name: "Flytt fra Access" })).toBeVisible();
    await expect(
      page.getByText(/Fødsels- eller d-nummeret du søkte med er historisk/),
    ).toBeVisible();
    await expect(page.getByText(/PID: 100245/)).toBeVisible();
    const skjema = page.getByRole("form", { name: "Grunnleggende saksinformasjon" });
    await expect(skjema.locator('input[name="personIdent"]')).toHaveValue("12345678901");
    await expect(skjema.locator('input[name="legacyPid"]')).toHaveValue("100245");
    await sjekkTilgjengelighet(page);

    await page.getByLabel("Kategori").selectOption({ index: 1 });
    await page.getByLabel("Kilde").selectOption({ index: 1 });
    await page.getByLabel("Enhet").selectOption({ index: 1 });
    await skjema.getByRole("button", { name: "Opprett sak" }).click();
    const dialog = page.getByRole("dialog", { name: "Opprett sak" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("123456 78901", { exact: true })).toBeVisible();
    await dialog.getByRole("button", { name: "Avbryt" }).focus();
    await page.keyboard.press("Enter");

    await expect(dialog).not.toBeVisible();
    expect(opprettKall).toBe(0);
    await expect(skjema.locator('input[name="legacyPid"]')).toHaveValue("100245");
    await expect(skjema.locator('input[name="personIdent"]')).toHaveValue("12345678901");
  });

  test("Access-oppslag uten tilgang viser feilmelding uten personkort eller opprettingsskjema", async ({
    page,
  }) => {
    await page.request.post(RouteConfig.API.FORHÅNDSUTFYLL_REGISTRER_SAK, {
      form: { fnr: "44556677001", legacyPid: "100245", legacyKilde: "UTREDNING" },
      maxRedirects: 0,
    });
    await page.goto(RouteConfig.REGISTRER_SAK);

    await expect(
      page.getByText("Du har ikke tilgang til å opprette sak på denne personen"),
    ).toBeVisible();
    await expect(page.getByLabel("Personinformasjon")).toHaveCount(0);
    await expect(page.getByText("Skjermet Testesen", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("form", { name: "Grunnleggende saksinformasjon" })).toHaveCount(0);
    await sjekkTilgjengelighet(page);
  });
});
