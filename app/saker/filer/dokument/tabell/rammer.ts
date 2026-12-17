import type { TElement } from "platejs";

/**
 * Tabellnode med valgfritt rammeflagg.
 *
 * `rammer` har tre tilstander:
 * - `true`: tabellen har rammer
 * - `false`: tabellen har ikke rammer
 * - mangler: dokumentet ble laget før flagget fantes, og den gamle regelen gjelder (se `harRammer`)
 */
export type TabellMedRammer = TElement & { rammer?: boolean };

/**
 * Om tabellen skal vises med rammer.
 *
 * Tabeller uten flagg følger den gamle regelen: rammer bare når tabellen har topptekstceller.
 * Samme regel ligger i `DokumentHtmlSerialiserer.kt` i watson-admin-api, slik at editoren og
 * PDF-en viser det samme.
 */
export function harRammer(tabell: TabellMedRammer): boolean {
  if (typeof tabell.rammer === "boolean") return tabell.rammer;
  return harTopptekstcelle(tabell.children);
}

/** Leter etter `th`. Stopper ved nøstede tabeller, slik backend gjør. */
function harTopptekstcelle(noder: unknown[]): boolean {
  return noder.some((node) => {
    if (!node || typeof node !== "object" || !("type" in node)) return false;
    const element = node as TElement;
    if (element.type === "th") return true;
    if (element.type === "table") return false;
    return harTopptekstcelle(element.children ?? []);
  });
}
