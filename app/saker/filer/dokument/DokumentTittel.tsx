import { BodyShort, Heading } from "@navikt/ds-react";
import { useEffect, useId, useRef, useState } from "react";

type DokumentTittelProps = {
  tittel: string;
  redigerbar: boolean;
  onEndre: (tittel: string) => void;
};

const STANDARDTITTEL = "Uten tittel";
const DOKUMENT_TITTEL_MAKS_TEGN = 255;
const VIS_TELLER_FRA = 200;

/** Inline tittelredigering øverst i editoren. Tittelen er sidens `h1`. */
export function DokumentTittel({ tittel, redigerbar, onEndre }: DokumentTittelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const maksLengdeId = useId();
  const gjenstående = DOKUMENT_TITTEL_MAKS_TEGN - tittel.length;
  const forLang = gjenstående < 0;
  const visTeller = tittel.length >= VIS_TELLER_FRA;
  const tellerTekst = forLang
    ? `${Math.abs(gjenstående)} tegn for mye`
    : `${gjenstående} tegn igjen`;
  const [statusTekst, setStatusTekst] = useState(visTeller ? tellerTekst : "");
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const varTellerSynligRef = useRef(visTeller);

  // Fang opp ved montering (komponenten remountes per dokument via key={docId}):
  // et nytt/utitelt dokument skal fokusere tittelfeltet så man kan skrive med en gang.
  const skalAutofokusere = useRef(redigerbar && tittel === STANDARDTITTEL);

  useEffect(() => {
    if (skalAutofokusere.current) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, []);

  useEffect(() => {
    if (statusTimerRef.current) {
      clearTimeout(statusTimerRef.current);
    }

    if (!redigerbar || !visTeller) {
      setStatusTekst("");
      varTellerSynligRef.current = false;
      return;
    }

    if (!varTellerSynligRef.current) {
      setStatusTekst(tellerTekst);
      varTellerSynligRef.current = true;
      return;
    }

    statusTimerRef.current = setTimeout(() => {
      setStatusTekst(tellerTekst);
    }, 1000);

    return () => {
      if (statusTimerRef.current) {
        clearTimeout(statusTimerRef.current);
      }
    };
  }, [redigerbar, tellerTekst, visTeller]);

  if (!redigerbar) {
    return (
      <Heading level="1" size="large">
        {tittel || STANDARDTITTEL}
      </Heading>
    );
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="text"
        value={tittel}
        onChange={(event) => onEndre(event.target.value)}
        aria-label="Dokumenttittel"
        aria-describedby={maksLengdeId}
        aria-invalid={forLang || undefined}
        placeholder={STANDARDTITTEL}
        className="w-full border-0 bg-transparent p-0 font-bold text-3xl leading-tight text-ax-text-default placeholder:text-ax-text-neutral-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-ax-border-focus rounded-sm"
      />
      <span id={maksLengdeId} className="sr-only">
        Dokumenttittel med plass til {DOKUMENT_TITTEL_MAKS_TEGN} tegn.
      </span>
      {visTeller && (
        <>
          <BodyShort
            size="small"
            aria-hidden
            className={`mt-1 ${forLang ? "text-ax-text-danger-subtle" : "text-ax-text-neutral-subtle"}`}
          >
            {tellerTekst}
          </BodyShort>
          <span role="status" className="sr-only">
            {statusTekst}
          </span>
        </>
      )}
    </div>
  );
}
