import { expect, test } from "@playwright/test";
import { ventPåHydrering } from "~/test/vent-på-hydrering";

const sporsmal = "Hvordan er førsteinntrykket ditt av Watson Sak?";
const tilbakemeldingsknapp = "Gi tilbakemelding på Watson Sak";

test.describe("Lumi-undersøkelse", () => {
  test("vises automatisk, kan åpnes fra innstillinger og husker avvisning", async ({ page }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByText(sporsmal)).toBeVisible();

    await page.getByRole("button", { name: "Lukk" }).last().click();
    await expect(page.getByText(sporsmal)).not.toBeVisible();
    await page.reload({ waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByText(sporsmal)).not.toBeVisible();

    await page.getByRole("button", { name: "Innstillinger" }).click();
    const innstillinger = page.getByRole("dialog", { name: "Innstillinger" });
    const undersokelse = innstillinger.getByRole("button", { name: tilbakemeldingsknapp });
    await expect(undersokelse).toBeVisible();
    await undersokelse.click();
    await expect(innstillinger).not.toBeVisible();
    await expect(page.getByText(sporsmal)).toBeVisible();

    await page.goto("/saker/101", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByRole("heading", { name: /^Sak 101/ })).toBeVisible();
    await expect(page.getByText(sporsmal)).not.toBeVisible();
  });

  test("viser informasjon om Lumi på personvernsiden", async ({ page }) => {
    await page.goto("/personvern", { waitUntil: "networkidle" });
    await ventPåHydrering(page);
    await expect(page.getByRole("heading", { name: "Brukerundersøkelser (Lumi)" })).toBeVisible();
  });
});
