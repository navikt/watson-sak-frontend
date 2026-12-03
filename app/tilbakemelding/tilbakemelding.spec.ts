// Testen forutsetter lokal mockmodus: local-* henter alle feature-flagg på, og MOCK_BRUKERAKTIVITET gir aktivitet.
import { expect, test } from "@playwright/test";
import { ventPåHydrering } from "~/test/vent-på-hydrering";

const sporsmal = "Hvordan er førsteinntrykket ditt av Watson Sak?";
const tilbakemeldingsknapp = "Gi tilbakemelding på Watson Sak";

// playwright.config.ts starter alle andre tester med undersøkelsen lukket. Her vil vi se den.
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Lumi-undersøkelse", () => {
  test("vises automatisk, kan åpnes fra innstillinger og husker avvisning", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    const lumiPanel = page.locator("[data-lumi-survey-panel-label]");
    await expect(lumiPanel.getByRole("heading", { name: sporsmal })).toBeVisible();

    await lumiPanel.getByRole("button", { name: "Lukk" }).click();
    await expect(lumiPanel).not.toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(lumiPanel).not.toBeVisible();

    await page.getByRole("button", { name: "Innstillinger" }).click();
    const innstillinger = page.getByRole("dialog", { name: "Innstillinger" });
    const undersokelse = innstillinger.getByRole("button", { name: tilbakemeldingsknapp });
    await expect(undersokelse).toBeVisible();
    await undersokelse.click();
    await expect(innstillinger).not.toBeVisible();
    await expect(lumiPanel.getByRole("heading", { name: sporsmal })).toBeVisible();
    await expect(lumiPanel.locator(":focus")).toHaveCount(1);

    await page.goto("/saker/101", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByRole("heading", { name: /^Sak 101/ })).toBeVisible();
    await expect(lumiPanel).not.toBeVisible();
  });

  test("viser informasjon om Lumi på personvernsiden", async ({ page }) => {
    await page.goto("/personvern", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByRole("heading", { name: "Brukerundersøkelser (Lumi)" })).toBeVisible();
  });
});
