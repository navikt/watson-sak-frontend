import { hentMockState } from "~/testing/mock-store/session.server";
import { hentHistorikk, leggTilKorrigeringshendelse } from "~/testing/mock-store/historikk.server";
import { hentAlleSaker } from "~/saker/mock-alle-saker.server";
import type { SakHendelse } from "~/saker/historikk/typer";
import type { Korrigeringsavvisning } from "./api.server";
import type {
  Korrigering,
  Korrigeringsgrunnlag,
  KorrigeringSteg,
  Korrigeringsskjema,
  Resultatfelt,
} from "./types";

/**
 * Speiler reglene i watson-admin-api (`Stegkorrigering`) mot historikken i mock-storen:
 * saken kan settes tilbake til et steg den har vært i, fra og med utredning. Stegbytter fra og med
 * stegbyttet ut av målsteget merkes som korrigert. Resultatene for målsteget og alle senere steg nullstilles,
 * også for steg saken ikke har vært innom.
 */
const STEGREKKEFØLGE = ["UTREDNING", "FORVALTNING", "STRAFFERETTSLIG_VURDERING", "POLITI"] as const;
type Målsteg = (typeof STEGREKKEFØLGE)[number];

/** Hendelsestyper i mock-storen som flytter saken til et steg. */
const STEGBYTTER = new Set([
  "SAK_OPPRETTET",
  "STATUS_ENDRET",
  "SAK_STATUS_ENDRET",
  "POLITIANMELDT",
]);
const KORRIGERBARE = new Set(
  [...STEGBYTTER, "SAK_RESULTAT_ENDRET"].filter((t) => t !== "SAK_OPPRETTET"),
);

const STATUS_VED_STEG: Record<Målsteg, Korrigering["nyStatus"]> = {
  UTREDNING: "AKTIV",
  FORVALTNING: "VENTER_PA_VEDTAK",
  STRAFFERETTSLIG_VURDERING: "AKTIV",
  POLITI: "VENTER_PA_RESULTAT",
};

const UTDATERT = "Ressursen er endret av en annen bruker. Last inn på nytt og prøv igjen.";
const IKKE_FUNNET = "Fant ingen sak med denne saks-ID-en.";

type MockSak = ReturnType<typeof hentAlleSaker>[number];

/**
 * Mock-sakene har ingen versjon. Versjonen regnes ut fra innholdet som korrigeringen avhenger av, så
 * enhver endring etter forhåndsvisningen gir versjonskonflikt, som i backend.
 */
function versjon(request: Request, sak: MockSak): number {
  const innhold = JSON.stringify([
    sak.steg,
    sak.status,
    sak.resultat ?? null,
    sak.ytelser.map((ytelse) => ytelse.endeligBelop),
    hentHistorikk(hentMockState(request), String(sak.id)).map((h) => [
      h.hendelseId,
      h.korrigert ?? false,
    ]),
  ]);
  let hash = 0;
  for (let i = 0; i < innhold.length; i++) hash = (hash * 31 + innhold.charCodeAt(i)) | 0;
  return hash >>> 0;
}

function normaliser(steg: SakHendelse["steg"] | MockSak["steg"]): KorrigeringSteg | null {
  if (!steg) return null;
  if (steg === "UTREDES") return "UTREDNING";
  if (steg === "ANMELDT") return "POLITI";
  return steg;
}

function erMålsteg(steg: KorrigeringSteg | null): steg is Målsteg {
  return STEGREKKEFØLGE.includes(steg as Målsteg);
}

/** Historikken eldst først, uten hendelser som er korrigert. */
function gjeldendeHistorikk(request: Request, sak: MockSak): SakHendelse[] {
  return hentHistorikk(hentMockState(request), String(sak.id))
    .filter((hendelse) => !hendelse.korrigert)
    .reverse();
}

type Inngang = { steg: KorrigeringSteg; hendelse: SakHendelse };

/** Hver gang saken gikk inn i et nytt steg. Korrigeringer er ikke innganger. */
function innganger(hendelser: SakHendelse[]): Inngang[] {
  const resultat: Inngang[] = [];
  for (const hendelse of hendelser) {
    const steg = normaliser(hendelse.steg);
    if (!steg || !STEGBYTTER.has(hendelse.hendelsesType)) continue;
    if (resultat.at(-1)?.steg !== steg) resultat.push({ steg, hendelse });
  }
  return resultat;
}

function sperre(sak: MockSak): string | null {
  if (sak.status === "I_BERO") return "Saken er i bero og må tas ut av bero før den kan korrigeres";
  if (sak.status === "PAAKLAGET") return "Saken har en påklaget henleggelse og kan ikke korrigeres";
  return null;
}

function grunnlagFor(request: Request, sak: MockSak): Korrigeringsgrunnlag {
  const steg = normaliser(sak.steg) ?? "OPPRETTET";
  const saksperre = sperre(sak);
  const tidligere = innganger(gjeldendeHistorikk(request, sak))
    .slice(0, -1)
    .map((inngang) => inngang.steg)
    .filter((s): s is Målsteg => erMålsteg(s) && s !== steg);
  return {
    sakId: sak.id,
    steg,
    status: sak.status ?? null,
    versjon: versjon(request, sak),
    muligeMalsteg: saksperre ? [] : [...new Set(tidligere)],
    sperre: saksperre,
  };
}

function finnSak(request: Request, sakId: number) {
  return hentAlleSaker(request).find((sak) => sak.id === sakId);
}

export function hentMockKorrigeringsgrunnlag(
  request: Request,
  sakId: number,
): Korrigeringsgrunnlag | Korrigeringsavvisning {
  const sak = finnSak(request, sakId);
  return sak ? grunnlagFor(request, sak) : { avvist: true, melding: IKKE_FUNNET };
}

/** Resultatfeltene som har en verdi i stegene som nullstilles. */
function nullstilteResultater(sak: MockSak, steg: Set<KorrigeringSteg>): Resultatfelt[] {
  const resultat = sak.resultat;
  const felt: Resultatfelt[] = [];
  if (steg.has("UTREDNING") && resultat?.utredning) felt.push("UTREDNINGSRESULTAT");
  if (steg.has("FORVALTNING") && resultat?.forvaltning) {
    felt.push("FORVALTNINGSRESULTAT");
    if (resultat.forvaltning.endeligUtfall) felt.push("ENDELIG_UTFALL");
  }
  // Vedtatt beløp ligger på ytelsene og kan finnes uten forvaltningsresultat.
  if (steg.has("FORVALTNING") && sak.ytelser.some((ytelse) => ytelse.endeligBelop != null)) {
    felt.push("VEDTATT_BELOP");
  }
  if (steg.has("STRAFFERETTSLIG_VURDERING") && resultat?.strafferettsligVurdering) {
    felt.push("STRAFFERETTSLIG_VURDERING");
  }
  if (steg.has("POLITI") && resultat?.politi) felt.push("POLITIRESULTAT");
  return felt;
}

type Plan = { korrigering: Korrigering; korrigerteHendelser: SakHendelse[]; sak: MockSak };

function planlegg(request: Request, skjema: Korrigeringsskjema): Plan | Korrigeringsavvisning {
  const sak = finnSak(request, skjema.sakId);
  if (!sak) return { avvist: true, melding: IKKE_FUNNET };
  const grunnlag = grunnlagFor(request, sak);
  if (grunnlag.sperre) return { avvist: true, melding: grunnlag.sperre };
  if (skjema.versjon !== grunnlag.versjon) return { avvist: true, melding: UTDATERT };
  const tilSteg = skjema.tilSteg;
  if (!erMålsteg(tilSteg) || !grunnlag.muligeMalsteg.includes(tilSteg)) {
    return { avvist: true, melding: `Saken kan ikke korrigeres til ${tilSteg}` };
  }

  const historikk = gjeldendeHistorikk(request, sak);
  const alleInnganger = innganger(historikk);
  const målIndeks = alleInnganger.map((inngang) => inngang.steg).lastIndexOf(tilSteg);
  const ut = alleInnganger[målIndeks + 1].hendelse;
  const korrigerteHendelser = historikk
    .slice(historikk.indexOf(ut))
    .filter((hendelse) => KORRIGERBARE.has(hendelse.hendelsesType));
  const stegSomNullstilles = new Set<KorrigeringSteg>(
    STEGREKKEFØLGE.slice(STEGREKKEFØLGE.indexOf(tilSteg)),
  );

  return {
    sak,
    korrigerteHendelser,
    korrigering: {
      sakId: sak.id,
      fraSteg: grunnlag.steg,
      tilSteg,
      nyStatus: STATUS_VED_STEG[tilSteg],
      korrigerteHendelser: korrigerteHendelser.map((hendelse) => ({
        hendelseId: hendelse.hendelseId,
        hendelsestype: hendelse.hendelsesType,
        tidspunkt: hendelse.tidspunkt,
        gammeltSteg: null,
        nyttSteg: normaliser(hendelse.steg),
      })),
      nullstilteResultater: nullstilteResultater(sak, stegSomNullstilles),
      korrigeringHendelseId: null,
    },
  };
}

export function forhandsvisMockKorrigering(request: Request, skjema: Korrigeringsskjema) {
  const plan = planlegg(request, skjema);
  return "avvist" in plan ? plan : plan.korrigering;
}

export function mockKorriger(
  request: Request,
  skjema: Korrigeringsskjema,
  opprettetAvNavn: string,
): Korrigering | Korrigeringsavvisning {
  const plan = planlegg(request, skjema);
  if ("avvist" in plan) return plan;
  const { sak, korrigering, korrigerteHendelser } = plan;

  const felt = new Set(korrigering.nullstilteResultater);
  if (sak.resultat) {
    sak.resultat = {
      ...sak.resultat,
      ...(felt.has("UTREDNINGSRESULTAT") && { utredning: null }),
      ...(felt.has("FORVALTNINGSRESULTAT") && { forvaltning: null }),
      ...(felt.has("STRAFFERETTSLIG_VURDERING") && { strafferettsligVurdering: null }),
      ...(felt.has("POLITIRESULTAT") && { politi: null }),
    };
  }
  if (felt.has("VEDTATT_BELOP")) {
    sak.ytelser = sak.ytelser.map((ytelse) => ({ ...ytelse, endeligBelop: null }));
  }
  sak.steg = korrigering.tilSteg;
  sak.status = korrigering.nyStatus;
  sak.avsluttetTidspunkt = null;

  for (const hendelse of korrigerteHendelser) hendelse.korrigert = true;
  const hendelse = leggTilKorrigeringshendelse(hentMockState(request), sak, {
    korrigertFraSteg: korrigering.fraSteg,
    korrigeringBegrunnelse: skjema.begrunnelse,
    berortSaksbehandlerNavn: skjema.meldtAvNavIdent,
    opprettetAvNavn,
  });
  return { ...korrigering, korrigeringHendelseId: hendelse.hendelseId };
}
