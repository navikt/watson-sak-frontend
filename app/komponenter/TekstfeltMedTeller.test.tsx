import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { TekstfeltMedTeller } from "./TekstfeltMedTeller";

describe("TekstfeltMedTeller", () => {
  it("viser antall tegn igjen for et tomt kontrollert felt", () => {
    render(<TekstfeltMedTeller label="Beskrivelse" maxLength={100} value="" onChange={() => {}} />);

    expect(screen.getByText("100 tegn igjen")).toBeTruthy();
  });

  it("oppdaterer telleren når et kontrollert felt endres", () => {
    function KontrollertFelt() {
      const [verdi, setVerdi] = useState("");

      return (
        <TekstfeltMedTeller
          label="Beskrivelse"
          maxLength={5}
          value={verdi}
          onChange={(event) => setVerdi(event.currentTarget.value)}
        />
      );
    }

    render(<KontrollertFelt />);
    fireEvent.change(screen.getByRole("textbox", { name: "Beskrivelse" }), {
      target: { value: "abc" },
    });

    expect(screen.getByText("2 tegn igjen")).toBeTruthy();
  });

  it("oppdaterer telleren for et ukontrollert felt med defaultValue", () => {
    render(<TekstfeltMedTeller label="Beskrivelse" maxLength={5} defaultValue="a" />);

    const input = screen.getByRole("textbox", { name: "Beskrivelse" });
    fireEvent.change(input, { target: { value: "abc" } });

    expect(screen.getByText("2 tegn igjen")).toBeTruthy();
  });

  it("lar brukeren skrive over grensa og viser feilmeldingen", () => {
    render(<TekstfeltMedTeller label="Beskrivelse" maxLength={2} defaultValue="" />);

    const input = screen.getByRole("textbox", { name: "Beskrivelse" });
    fireEvent.change(input, { target: { value: "abcd" } });

    expect(input.hasAttribute("maxlength")).toBe(false);
    expect(screen.getByText("2 tegn for mye").className).toContain("text-ax-text-danger-subtle");
  });

  it.each([
    ["disabled", { disabled: true }],
    ["readOnly", { readOnly: true }],
  ])("skjuler telleren når feltet er %s", (_tilstand, props) => {
    render(<TekstfeltMedTeller label="Beskrivelse" maxLength={100} {...props} />);

    expect(screen.queryByText("100 tegn igjen")).toBeNull();
  });

  it("kobler feltet til skjermleserbeskrivelsen av maks lengde", () => {
    render(<TekstfeltMedTeller label="Beskrivelse" maxLength={100} value="" onChange={() => {}} />);

    const input = screen.getByRole("textbox", { name: "Beskrivelse" });
    const beskrivelse = screen.getByText("Tekstfelt med plass til 100 tegn.");

    expect(input.getAttribute("aria-describedby")).toContain(beskrivelse.id);
  });
});
