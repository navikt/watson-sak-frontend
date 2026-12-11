import { FilterIcon } from "@navikt/aksel-icons";
import { Button, Modal } from "@navikt/ds-react";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

type ResponsivtSidepanelProps = {
  tittel: string;
  knappetekst: string;
  antallAktive?: number;
  children: React.ReactNode;
  className?: string;
  inlineElement?: "aside" | "div";
  role?: React.AriaRole;
  "aria-label"?: string;
};

const XL_BREDDE = 1280;
const SIDEPANELSKUFF_CLASSNAME =
  "!fixed !inset-y-0 !right-0 !left-auto !m-0 open:!flex !h-dvh !max-h-none !w-[min(100vw,24rem)] !max-w-full !transform-none !flex-col !rounded-none";

export function useErMinst(breakpoint: number) {
  const [erMinst, setErMinst] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;

    const mediespørring = window.matchMedia(`(min-width: ${breakpoint}px)`);
    const oppdaterBredde = () => setErMinst(mediespørring.matches);
    oppdaterBredde();
    mediespørring.addEventListener("change", oppdaterBredde);

    return () => mediespørring.removeEventListener("change", oppdaterBredde);
  }, [breakpoint]);

  return erMinst;
}

type SidepanelskuffProps = {
  tittel: string;
  åpen: boolean;
  onLukk: () => void;
  children: ReactNode;
};

export function Sidepanelskuff({ tittel, åpen, onLukk, children }: SidepanelskuffProps) {
  // Modalen holdes montert slik at lokal tilstand i innholdet (f.eks. kommentarutkast)
  // overlever lukking.
  return (
    <Modal
      open={åpen}
      onClose={onLukk}
      header={{ heading: tittel }}
      closeOnBackdropClick
      placement="top"
      className={SIDEPANELSKUFF_CLASSNAME}
    >
      <Modal.Body className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</Modal.Body>
    </Modal>
  );
}

export function ResponsivtSidepanel({
  tittel,
  knappetekst,
  antallAktive = 0,
  children,
  className,
  inlineElement = "div",
  role,
  "aria-label": ariaLabel,
}: ResponsivtSidepanelProps) {
  const erBredSkjerm = useErMinst(XL_BREDDE);
  const [erÅpen, setErÅpen] = useState(false);
  const Panel = inlineElement;
  const panel = (
    <Panel
      role={role}
      aria-label={ariaLabel}
      className={erBredSkjerm ? className : `min-h-0 flex-1 overflow-y-auto ${className ?? ""}`}
    >
      {children}
    </Panel>
  );

  if (erBredSkjerm) return panel;

  const knappetekstMedAntall = antallAktive > 0 ? `${knappetekst} (${antallAktive})` : knappetekst;

  return (
    <>
      <div className="flex justify-end">
        <Button
          type="button"
          variant="secondary"
          size="small"
          icon={<FilterIcon aria-hidden="true" />}
          aria-haspopup="dialog"
          aria-expanded={erÅpen}
          onClick={() => setErÅpen(true)}
        >
          {knappetekstMedAntall}
        </Button>
      </div>
      <Sidepanelskuff tittel={tittel} åpen={erÅpen} onLukk={() => setErÅpen(false)}>
        {panel}
      </Sidepanelskuff>
    </>
  );
}
