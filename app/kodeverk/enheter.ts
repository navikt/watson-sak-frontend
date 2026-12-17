import type { Kodeverk } from "~/saker/api.server";

/**
 * Oversetter en enhetskode (f.eks. "hu424t") til enhetsnavnet ("Nord").
 * Ukjente koder vises som de er, slik at UI-et aldri blir tomt.
 */
export function finnEnhetsnavn(enheter: Kodeverk["enheter"], kode: string): string {
  return enheter.find((enhet) => enhet.kode === kode)?.beskrivelse ?? kode;
}

/**
 * Verdien til dokumentvariabelen «avdeling» i mockmodus: hovedavdelingens navn med små
 * bokstaver («vest»), slik at «Nav kontroll » + avdeling blir «Nav kontroll vest».
 * Mot backend løses variabelen av watson-admin-api, som også mapper underenheter.
 */
export function tilAvdelingsvariabel(
  enheter: Kodeverk["enheter"],
  kode: string,
): string | undefined {
  return enheter.find((enhet) => enhet.kode === kode)?.beskrivelse.toLowerCase();
}
