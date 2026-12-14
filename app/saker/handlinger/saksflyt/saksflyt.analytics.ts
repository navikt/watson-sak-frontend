import { sporHendelse } from "~/analytics/analytics";
import { saksalder } from "~/analytics/saksalder";
import type { TillatteHandlingerResponse } from "~/saker/types.backend";
import { INGEN_STATUS, type Innsending, type Sakshandling, type Verdier } from "./saksflyt";
import type { SaksflytStart } from "./SaksflytModal";

type Tilstand = TillatteHandlingerResponse["tilstand"];

/** Det som ble sendt, lagret til svaret fra serveren kommer. */
export type SendtSaksflyt = {
  handlingId: Sakshandling["id"];
  innsending: Innsending;
  fraSteg: Tilstand["steg"];
  fraStatus: Tilstand["status"];
  tilStatus: string | null;
};

type Sporing = [Parameters<typeof sporHendelse>[0], Record<string, string>];

function normalisertStatus(status: string | null | undefined): string {
  return !status || status === INGEN_STATUS ? "AKTIV" : status;
}

/** Bygger det som trengs for å spore en innsending. Kalles før skjemaet sendes. */
export function lagSendtSaksflyt(
  handling: Sakshandling,
  verdier: Verdier,
  tilstand: Tilstand,
  innsending: Innsending = handling.innsending,
): SendtSaksflyt {
  return {
    handlingId: handling.id,
    innsending,
    fraSteg: tilstand.steg,
    fraStatus: tilstand.status,
    tilStatus: innsending.handling === "endre_status" ? (verdier.status ?? null) : null,
  };
}

/**
 * Hendelsene som skal sendes når saksflyten er lagret.
 *
 * Sender bare faste koder (steg, status, handlings-ID) og saksalder som intervall.
 * Aldri sak-ID, beløp eller fritekst.
 */
export function hendelserVedLagring(sendt: SendtSaksflyt, sakOpprettet?: string): Sporing[] {
  const alder = saksalder(sakOpprettet);
  const { innsending } = sendt;

  if (innsending.handling === "endre_status") {
    const fra = normalisertStatus(sendt.fraStatus);
    const til = normalisertStatus(sendt.tilStatus);
    const hendelser: Sporing[] = [["sak status endret", { fra, til, saksalder: alder }]];
    if (til === "I_BERO" && fra !== "I_BERO") {
      hendelser.push(["sak satt på vent", { fra, saksalder: alder }]);
    }
    if (fra === "I_BERO" && til !== "I_BERO") {
      hendelser.push(["sak gjenopptatt", { til, saksalder: alder }]);
    }
    return hendelser;
  }

  if (innsending.handling === "lagre_resultat") {
    return [
      [
        "sak resultat lagret",
        { handling: sendt.handlingId, steg: sendt.fraSteg, saksalder: alder },
      ],
    ];
  }

  return [
    [
      "sak steg endret",
      { fra: sendt.fraSteg, til: innsending.steg, handling: sendt.handlingId, saksalder: alder },
    ],
  ];
}

export const saksflytAnalytics = {
  åpnet(start: SaksflytStart) {
    sporHendelse("saksflyt åpnet", { start });
  },
  avbrutt(start: SaksflytStart, handlingId: string | null) {
    sporHendelse("saksflyt avbrutt", { start, handling: handlingId ?? "meny" });
  },
  lagret(sendt: SendtSaksflyt, sakOpprettet?: string) {
    for (const [hendelse, data] of hendelserVedLagring(sendt, sakOpprettet)) {
      sporHendelse(hendelse, data);
    }
  },
  feilet(sendt: SendtSaksflyt) {
    sporHendelse("saksflyt lagring feilet", {
      handling: sendt.handlingId,
      innsending: sendt.innsending.handling,
    });
  },
};
