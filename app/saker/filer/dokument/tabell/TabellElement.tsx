import { PlateElement, useEditorReadOnly } from "platejs/react";
import type { PlateElementProps } from "platejs/react";
import type { TElement } from "platejs";
import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { TASTATURSTEG, flyttSkillelinje, prosentbredder } from "./kolonnebredder";
import { harRammer } from "./rammer";
import type { TabellMedRammer } from "./rammer";

type TabellElementType = TabellMedRammer & { colSizes?: number[] };

function antallKolonner(element: TElement): number {
  const førsteRad = element.children[0] as TElement | undefined;
  return førsteRad?.children?.length ?? 0;
}

/**
 * Tabell med faste kolonnebredder. Bredden styres av `colSizes` (relative vekter), og PDF-en
 * i watson-admin-api bruker samme regel, så tabellen ser lik ut begge steder.
 *
 * Saksbehandleren endrer bredden ved å dra i skillelinjene mellom kolonnene, eller ved å
 * fokusere en skillelinje og bruke piltastene.
 *
 * Tabeller uten rammer får klassen `uten-rammer`. Editoren viser da stiplede hjelpelinjer,
 * mens PDF-en ikke har linjer (se `harRammer`).
 */
export function TabellElement(props: PlateElementProps<TabellElementType>) {
  const { editor, element, children } = props;
  const readOnly = useEditorReadOnly();
  const tabellRef = useRef<HTMLTableElement>(null);
  const dra = useRef<{ indeks: number; startX: number; startBredder: number[] } | null>(null);
  const [utkast, settUtkast] = useState<number[] | null>(null);

  const kolonner = antallKolonner(element);
  const lagrede = prosentbredder(element.colSizes, kolonner);
  const bredder = utkast ?? lagrede;

  function lagre(nyeBredder: number[]) {
    editor.tf.setNodes<TabellElementType>(
      { colSizes: nyeBredder },
      { at: editor.api.findPath(element) },
    );
  }

  function håndterPekerNed(indeks: number, event: PointerEvent<HTMLDivElement>) {
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dra.current = { indeks, startX: event.clientX, startBredder: lagrede };
  }

  function håndterPekerFlytt(event: PointerEvent<HTMLDivElement>) {
    const tabellbredde = tabellRef.current?.getBoundingClientRect().width;
    if (!dra.current || !tabellbredde) return;
    const endring = ((event.clientX - dra.current.startX) / tabellbredde) * 100;
    settUtkast(flyttSkillelinje(dra.current.startBredder, dra.current.indeks, endring));
  }

  function håndterPekerOpp(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (utkast) lagre(utkast);
    avsluttDra();
  }

  /** Nullstiller et drag uten å lagre, for eksempel når nettleseren sender `pointercancel`. */
  function avsluttDra() {
    dra.current = null;
    settUtkast(null);
  }

  function håndterTastatur(indeks: number, event: KeyboardEvent<HTMLDivElement>) {
    const endring =
      event.key === "ArrowLeft" ? -TASTATURSTEG : event.key === "ArrowRight" ? TASTATURSTEG : 0;
    if (endring === 0) return;
    event.preventDefault();
    lagre(flyttSkillelinje(lagrede, indeks, endring));
  }

  let venstrekant = 0;
  const skillelinjer = bredder.slice(0, -1).map((bredde, indeks) => {
    venstrekant += bredde;
    return { indeks, posisjon: venstrekant, bredde };
  });

  return (
    <PlateElement {...props} as="div" className="relative">
      <table
        ref={tabellRef}
        className={harRammer(element) ? undefined : "uten-rammer"}
        style={{ tableLayout: "fixed", width: "100%" }}
      >
        <colgroup>
          {bredder.map((bredde, indeks) => (
            <col key={indeks} style={{ width: `${bredde}%` }} />
          ))}
        </colgroup>
        <tbody>{children}</tbody>
      </table>
      {!readOnly &&
        skillelinjer.map(({ indeks, posisjon, bredde }) => (
          <div
            key={indeks}
            contentEditable={false}
            role="separator"
            aria-orientation="vertical"
            aria-label={`Endre bredde mellom kolonne ${indeks + 1} og ${indeks + 2}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(posisjon)}
            aria-valuetext={`Kolonne ${indeks + 1} bruker ${Math.round(bredde)} prosent av tabellbredden`}
            tabIndex={0}
            className={
              "absolute inset-y-0 z-10 w-3 -translate-x-1/2 cursor-col-resize touch-none select-none " +
              "after:absolute after:inset-y-0 after:left-1/2 after:w-0.5 after:-translate-x-1/2 " +
              "hover:after:bg-ax-bg-accent-strong focus-visible:outline-none focus-visible:after:bg-ax-bg-accent-strong"
            }
            style={{ left: `${posisjon}%` }}
            onPointerDown={(event) => håndterPekerNed(indeks, event)}
            onPointerMove={håndterPekerFlytt}
            onPointerUp={håndterPekerOpp}
            onPointerCancel={avsluttDra}
            onLostPointerCapture={avsluttDra}
            // Capture-fase: editoren stopper keydown på vei opp, så vanlig onKeyDown når aldri fram.
            onKeyDownCapture={(event) => håndterTastatur(indeks, event)}
          />
        ))}
    </PlateElement>
  );
}
