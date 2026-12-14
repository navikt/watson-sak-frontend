export type Saksalder = "0-7d" | "8-30d" | "31-90d" | "91-365d" | "365d+" | "ukjent";

const DAG_MS = 24 * 60 * 60 * 1000;

/**
 * Sakens alder som grovt intervall, til bruk i analysehendelser.
 *
 * Bruker intervaller og ikke eksakt alder, slik at hendelsen ikke kan kobles til én bestemt sak.
 */
export function saksalder(opprettet: string | null | undefined, nå: Date = new Date()): Saksalder {
  if (!opprettet) return "ukjent";
  const tidspunkt = new Date(opprettet).getTime();
  if (Number.isNaN(tidspunkt)) return "ukjent";
  const dager = Math.floor((nå.getTime() - tidspunkt) / DAG_MS);
  if (dager < 0) return "ukjent";
  if (dager <= 7) return "0-7d";
  if (dager <= 30) return "8-30d";
  if (dager <= 90) return "31-90d";
  if (dager <= 365) return "91-365d";
  return "365d+";
}
