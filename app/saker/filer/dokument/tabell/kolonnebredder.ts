/** Minste bredde en kolonne kan dras ned til, i prosent av tabellbredden. */
export const MINSTE_KOLONNEBREDDE = 5;

/** Hvor mange prosentpoeng en piltast flytter skillelinja. */
export const TASTATURSTEG = 5;

/**
 * Gjør tabellens `colSizes` om til prosentbredder som summerer til 100.
 *
 * `colSizes` tolkes som relative vekter, akkurat som i PDF-serialisereren i watson-admin-api.
 * Kolonner uten gyldig vekt (for eksempel `0`, som Plate gir en ny kolonne) får snittet av
 * de andre. Mangler verdiene helt, eller stemmer ikke antallet med kolonnene, deles bredden
 * likt. Reglene er de samme som i PDF-en, så tabellen ser lik ut begge steder.
 */
export function prosentbredder(colSizes: unknown, antallKolonner: number): number[] {
  if (antallKolonner <= 0) return [];
  const like = Array.from({ length: antallKolonner }, () => 100 / antallKolonner);
  if (!Array.isArray(colSizes) || colSizes.length !== antallKolonner) return like;
  const erGyldig = (v: unknown): v is number =>
    typeof v === "number" && Number.isFinite(v) && v > 0;
  const gyldige = colSizes.filter(erGyldig);
  if (gyldige.length === 0) return like;
  // Skaler med største vekt før snitt og sum, ellers kan store, endelige tall flyte over til Infinity.
  const største = Math.max(...gyldige);
  const snitt = gyldige.reduce((a, b) => a + b / største, 0) / gyldige.length;
  const vekter = colSizes.map((v) => (erGyldig(v) ? v / største : snitt));
  const sum = vekter.reduce((a, b) => a + b, 0);
  return vekter.map((v) => (v / sum) * 100);
}

/**
 * Flytter skillelinja mellom kolonne `indeks` og `indeks + 1` med `endring` prosentpoeng.
 * Bare de to nabokolonnene endres, så tabellen beholder full bredde. Ingen av dem blir
 * smalere enn [MINSTE_KOLONNEBREDDE].
 */
export function flyttSkillelinje(bredder: number[], indeks: number, endring: number): number[] {
  const venstre = bredder[indeks];
  const høyre = bredder[indeks + 1];
  if (venstre === undefined || høyre === undefined) return bredder;
  const par = venstre + høyre;
  // Uten plass til to minstebredder ville klemmingen gitt feil retning eller negative bredder.
  if (par < 2 * MINSTE_KOLONNEBREDDE) return bredder;
  const nyVenstre = Math.min(
    Math.max(venstre + endring, MINSTE_KOLONNEBREDDE),
    par - MINSTE_KOLONNEBREDDE,
  );
  const resultat = [...bredder];
  resultat[indeks] = avrund(nyVenstre);
  resultat[indeks + 1] = avrund(par - nyVenstre);
  return resultat;
}

function avrund(verdi: number) {
  return Math.round(verdi * 10) / 10;
}
