import { BodyLong, Button, Modal } from "@navikt/ds-react";
import { matchPath, useBlocker, useNavigate } from "react-router";
import { RouteConfig } from "~/routeConfig";

function IngenSaksdetaljTilgangModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      header={{ heading: "Du har ikke tilgang til saksdetaljer" }}
      width="small"
    >
      <Modal.Body>
        <BodyLong>
          Du er logget inn med lesetilgang for Watson-Holmes. Denne tilgangen lar deg se
          saksoversikter og statistikk, men ikke åpne saksdetaljer.
        </BodyLong>
      </Modal.Body>
      <Modal.Footer>
        <Button type="button" onClick={onClose}>
          OK
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

/** Beholder liste, filtre og søk når en Holmes-leser forsøker å åpne en sak. */
export function HolmesSaksdetaljSperre({ erLesebruker }: { erLesebruker: boolean }) {
  // React Router støtter bare én navigasjonssperre. Ordinære brukere har en egen sperre for ulagrede endringer.
  return erLesebruker ? <AktivHolmesSaksdetaljSperre /> : null;
}

function AktivHolmesSaksdetaljSperre() {
  const blocker = useBlocker(
    ({ nextLocation }) =>
      matchPath({ path: RouteConfig.SAKER_DETALJ, end: false }, nextLocation.pathname) !== null,
  );

  return (
    <IngenSaksdetaljTilgangModal
      open={blocker.state === "blocked"}
      onClose={() => {
        if (blocker.state === "blocked") blocker.reset();
      }}
    />
  );
}

/** Direkte lenker har ingen underliggende listeside å bli værende på. */
export function HolmesSaksdetaljAvvist() {
  const navigate = useNavigate();
  return (
    <IngenSaksdetaljTilgangModal
      open
      onClose={() => navigate(RouteConfig.ALLE_SAKER, { replace: true })}
    />
  );
}
