import { z } from "zod";

export const FILNAVN_MAKS_LENGDE = 200;

export const filnavnSchema = z
  .string()
  .trim()
  .min(1, "Filnavnet kan ikke være tomt")
  .max(FILNAVN_MAKS_LENGDE, `Filnavnet kan ikke være lengre enn ${FILNAVN_MAKS_LENGDE} tegn`)
  .refine((navn) => navn !== "." && navn !== "..", "Filnavnet er ugyldig")
  .refine((navn) => !/[\\/\p{Cc}]/u.test(navn), "Filnavnet inneholder ugyldige tegn");

export function splittFilnavn(filnavn: string): { navn: string; endelse: string } {
  const sistePunktum = filnavn.lastIndexOf(".");
  return sistePunktum > 0 && sistePunktum < filnavn.length - 1
    ? { navn: filnavn.slice(0, sistePunktum), endelse: filnavn.slice(sistePunktum) }
    : { navn: filnavn, endelse: "" };
}

export function medNyttFilnavn(opprinneligFilnavn: string, nyttNavn: string): string {
  const navn = filnavnSchema.parse(nyttNavn);
  return navn + splittFilnavn(opprinneligFilnavn).endelse;
}
