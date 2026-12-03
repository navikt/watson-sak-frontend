import { expect, test } from "@playwright/test";

import { resetMockData } from "~/test/reset-mock-data";
import { ventPåHydrering } from "~/test/vent-på-hydrering";

test.describe("Bilder i dokumenteditoren", () => {
  test.beforeEach(async ({ page }) => {
    await resetMockData(page);
    await page.goto("/saker/1011", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await page.getByRole("button", { name: "Opprett dokument" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Blankt dokument/ })
      .click();
    await page.waitForURL(/\/saker\/1011\/dokumenter\//);
    await ventPåHydrering(page);
  });

  test("viser opplastet bilde i bildevelgeren, men ikke under Filer etter lasting", async ({
    page,
  }) => {
    const filnavn = "dokumentbilde.png";
    const vanligFilnavn = "vanlig-bilde.png";
    const pngBuffer = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jXioAAAAASUVORK5CYII=",
      "base64",
    );
    const dialog = page.getByRole("dialog", { name: "Sett inn bilde i dokumentet" });

    await page.getByRole("button", { name: "Sett inn bilde" }).click();
    await expect(dialog).toBeVisible();
    await page.getByTestId("bilde-fil-input").setInputFiles({
      name: filnavn,
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Sett inn bilde" }).click();
    await expect(dialog.getByRole("button", { name: filnavn })).toBeVisible();

    await page.goto("/saker/1011", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    const filerKort = page.getByRole("heading", { name: "Filer" }).locator("xpath=../../..");
    await expect(filerKort.getByRole("button", { name: "Last opp filer" })).toBeVisible();
    await filerKort.locator('input[type="file"]').setInputFiles({
      name: vanligFilnavn,
      mimeType: "image/png",
      buffer: pngBuffer,
    });
    await expect(filerKort.getByText(vanligFilnavn, { exact: true })).toBeVisible();

    await page.reload({ waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(filerKort.getByText(filnavn, { exact: true })).toHaveCount(0);
    await expect(filerKort.getByText(vanligFilnavn, { exact: true })).toBeVisible();
  });
});
