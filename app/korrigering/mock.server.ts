import { hentAlleSaker } from "~/saker/mock-alle-saker.server";
import type { Korrigeringsavvisning } from "./api.server";
import type {
  Korrigering,
  Korrigeringsgrunnlag,
  KorrigeringSteg,
  Korrigeringsskjema,
  Resultatfelt,
} from "./types";

/**
 * Forenklet utgave av reglene i watson-admin-api for lokal utvikling og demo. Mockdataene har ikke
 * hendelseshistorikk, så alle steg før gjeldende steg regnes som mulige, fra og med utredning.
 */
const STEGREKKEFØLGE = ["UTREDNING", "FORVALTNING", "STRAFFERETTSLIG_VURDERING", "POLITI"] as const;

const STATUS_VED_STEG: Partial<Record<KorrigeringSteg, Korrigering["nyStatus"]>> = {
  UTREDNING: "AKTIV",
  FORVALTNING: "VENTER_PA_VEDTAK",
  STRAFFERETTSLIG_VURDERING: "AKTIV",
  POLITI: "VENTER_PA_RESULTAT",
};

const MOCK_VERSJON = 0;

/** Resultatene i målsteget og stegene etter nullstilles, som i watson-admin-api. */
const RESULTATFELT_FOR_STEG: Record<(typeof STEGREKKEFØLGE)[number], Resultatfelt[]> = {
  UTREDNING: ["UTREDNINGSRESULTAT"],
  FORVALTNING: ["FORVALTNINGSRESULTAT", "ENDELIG_UTFALL", "VEDTATT_BELOP"],
  STRAFFERETTSLIG_VURDERING: ["STRAFFERETTSLIG_VURDERING", "ENDELIG_UTFALL"],
  POLITI: ["POLITIRESULTAT"],
};

function finnSak(request: Request, sakId: number) {
  return hentAlleSaker(request).find((sak) => sak.id === sakId);
}

function grunnlagFor(sak: NonNullable<ReturnType<typeof finnSak>>): Korrigeringsgrunnlag {
  const steg = sak.steg === "UTREDES" ? "UTREDNING" : sak.steg === "ANMELDT" ? "POLITI" : sak.steg;
  const sperre =
    sak.status === "I_BERO"
      ? "Saken er i bero og må tas ut av bero før den kan korrigeres"
      : sak.status === "PAAKLAGET"
        ? "Saken har en påklaget henleggelse og kan ikke korrigeres"
        : null;
  const indeks =
    steg === "AVSLUTTET" ? STEGREKKEFØLGE.length : STEGREKKEFØLGE.indexOf(steg as never);
  return {
    sakId: sak.id,
    steg,
    status: sak.status ?? null,
    versjon: MOCK_VERSJON,
    muligeMalsteg: sperre || indeks <= 0 ? [] : STEGREKKEFØLGE.slice(0, indeks),
    sperre,
  };
}

export function hentMockKorrigeringsgrunnlag(
  request: Request,
  sakId: number,
): Korrigeringsgrunnlag | Korrigeringsavvisning {
  const sak = finnSak(request, sakId);
  return sak ? grunnlagFor(sak) : { avvist: true, melding: "Fant ingen sak med denne saks-ID-en." };
}

/** Mockdataene har ikke resultater, så forhåndsvisningen viser feltene for stegene fra målsteget til gjeldende steg. */
function nullstilteResultater(
  tilSteg: KorrigeringSteg,
  gjeldendeSteg: KorrigeringSteg,
): Resultatfelt[] {
  const fra = STEGREKKEFØLGE.indexOf(tilSteg as never);
  const til =
    gjeldendeSteg === "AVSLUTTET"
      ? STEGREKKEFØLGE.length
      : STEGREKKEFØLGE.indexOf(gjeldendeSteg as never);
  return [
    ...new Set(STEGREKKEFØLGE.slice(fra, til).flatMap((steg) => RESULTATFELT_FOR_STEG[steg])),
  ];
}

function planlegg(
  request: Request,
  skjema: Korrigeringsskjema,
): Korrigering | Korrigeringsavvisning {
  const sak = finnSak(request, skjema.sakId);
  if (!sak) return { avvist: true, melding: "Fant ingen sak med denne saks-ID-en." };
  const grunnlag = grunnlagFor(sak);
  if (grunnlag.sperre) return { avvist: true, melding: grunnlag.sperre };
  if (!grunnlag.muligeMalsteg.includes(skjema.tilSteg)) {
    return { avvist: true, melding: `Saken kan ikke korrigeres til ${skjema.tilSteg}` };
  }
  return {
    sakId: sak.id,
    fraSteg: grunnlag.steg,
    tilSteg: skjema.tilSteg,
    nyStatus: STATUS_VED_STEG[skjema.tilSteg] ?? null,
    korrigerteHendelser: [
      {
        hendelseId: "00000000-0000-4000-8000-000000000226",
        hendelsestype: "SAK_STATUS_ENDRET",
        tidspunkt: new Date().toISOString(),
        gammeltSteg: skjema.tilSteg,
        nyttSteg: grunnlag.steg,
      },
    ],
    nullstilteResultater: nullstilteResultater(skjema.tilSteg, grunnlag.steg),
    korrigeringHendelseId: null,
  };
}

export function forhandsvisMockKorrigering(request: Request, skjema: Korrigeringsskjema) {
  return planlegg(request, skjema);
}

export function mockKorriger(request: Request, skjema: Korrigeringsskjema) {
  const plan = planlegg(request, skjema);
  if ("avvist" in plan) return plan;
  const sak = finnSak(request, skjema.sakId);
  if (sak) {
    sak.steg = plan.tilSteg;
    sak.status = plan.nyStatus;
  }
  return { ...plan, korrigeringHendelseId: crypto.randomUUID() };
}
