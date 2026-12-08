import { BodyShort, TextField, type TextFieldProps } from "@navikt/ds-react";
import { forwardRef, useEffect, useId, useState } from "react";

export interface TekstfeltMedTellerProps extends Omit<TextFieldProps, "maxLength"> {
  maxLength: number;
}

/** Tekstfelt som viser hvor mange tegn brukeren har igjen. */
export const TekstfeltMedTeller = forwardRef<HTMLInputElement, TekstfeltMedTellerProps>(
  function TekstfeltMedTeller(
    {
      maxLength,
      value,
      defaultValue,
      onChange,
      readOnly,
      disabled,
      className,
      size,
      "aria-describedby": ariaDescribedBy,
      ...props
    },
    ref,
  ) {
    const maksLengdeId = useId();
    const [ukontrollertVerdi, setUkontrollertVerdi] = useState(
      defaultValue !== undefined ? String(defaultValue) : "",
    );
    const [debouncedTekst, setDebouncedTekst] = useState("");

    const gjeldendeLengde = value !== undefined ? String(value).length : ukontrollertVerdi.length;
    const gjenstående = maxLength - gjeldendeLengde;
    const visTeller = !readOnly && !disabled;
    const tellerTekst =
      gjenstående < 0 ? `${Math.abs(gjenstående)} tegn for mye` : `${gjenstående} tegn igjen`;

    useEffect(() => {
      if (!visTeller || gjenstående >= 20) {
        setDebouncedTekst("");
        return;
      }

      const timeout = window.setTimeout(() => setDebouncedTekst(tellerTekst), 1500);
      return () => window.clearTimeout(timeout);
    }, [gjenstående, tellerTekst, visTeller]);

    return (
      <div className={className}>
        <TextField
          {...props}
          ref={ref}
          value={value}
          defaultValue={defaultValue}
          readOnly={readOnly}
          disabled={disabled}
          size={size}
          aria-describedby={
            [ariaDescribedBy, visTeller ? maksLengdeId : undefined].filter(Boolean).join(" ") ||
            undefined
          }
          onChange={(event) => {
            if (value === undefined) {
              setUkontrollertVerdi(event.currentTarget.value);
            }
            onChange?.(event);
          }}
        />
        <span id={maksLengdeId} className="sr-only">
          Tekstfelt med plass til {maxLength} tegn.
        </span>
        {visTeller && (
          <BodyShort
            size={size}
            aria-hidden
            className={
              gjenstående < 0
                ? "mt-1 text-ax-text-danger-subtle"
                : "mt-1 text-ax-text-neutral-subtle"
            }
          >
            {tellerTekst}
          </BodyShort>
        )}
        {visTeller && gjenstående < 20 && (
          <span role="status" className="sr-only">
            {debouncedTekst}
          </span>
        )}
      </div>
    );
  },
);
