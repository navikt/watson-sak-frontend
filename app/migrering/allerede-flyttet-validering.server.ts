// Formatsjekk ved tillitsgrensen i BFF (TH-193). Tilgang og alle forretningsregler avgjøres i watson-admin-api.

const KANDIDAT_ID = /^[A-Z_]{1,30}:[0-9]{1,12}$/;
const SAK_ID = /^[1-9][0-9]{0,17}$/;

function tekst(formData: FormData, felt: string): string | null {
  const verdi = formData.get(felt);
  return typeof verdi === "string" ? verdi.trim() : null;
}

/** `<kilde>:<pid>`, samme format som backend godtar. Ellers `null`. */
export function parseKandidatId(formData: FormData): string | null {
  const verdi = tekst(formData, "kandidatId");
  return verdi && KANDIDAT_ID.test(verdi) ? verdi : null;
}

/** Positivt heltall uten ledende null, innenfor Long i backend. Ellers `null`. */
export function parseSakId(formData: FormData): string | null {
  const verdi = tekst(formData, "sakId");
  return verdi && SAK_ID.test(verdi) ? verdi : null;
}
