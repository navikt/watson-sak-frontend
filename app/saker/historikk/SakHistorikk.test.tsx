import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { createMemoryRouter, data, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HISTORIKK_BESKRIVELSE_MAKS_TEGN,
  HISTORIKK_TITTEL_MAKS_TEGN,
  historikkSkjema,
} from "./historikk-skjema";
import type { SakHendelse } from "./typer";
import { SakHistorikk } from "./SakHistorikk";

vi.mock("~/auth/innlogget-bruker", () => ({
  useInnloggetBruker: () => ({
    navIdent: "Z999999",
    name: "Saks Behandlersen",
    preferredUsername: "test",
    enhet: "4812",
  }),
}));

vi.mock("@navikt/ds-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@navikt/ds-react")>();

  return {
    ...actual,
    Textarea: ({
      label,
      error: _error,
      description: _description,
      hideLabel: _hideLabel,
      resize: _resize,
      maxLength,
      ...props
    }: React.ComponentPropsWithoutRef<"textarea"> & {
      label?: React.ReactNode;
      error?: React.ReactNode;
      description?: React.ReactNode;
      hideLabel?: boolean;
      resize?: boolean;
    }) => (
      <label>
        {label}
        <textarea {...props} maxLength={maxLength} />
        {maxLength !== undefined && (
          <span>{maxLength - String(props.value ?? "").length} tegn igjen</span>
        )}
      </label>
    ),
  };
});

function lagBackendHendelse(overrides: Partial<SakHendelse> = {}): SakHendelse {
  return {
    hendelseId: "00000000-0000-4000-8000-000000000123",
    tidspunkt: "2026-03-31T10:15:00Z",
    hendelsesType: "SAK_OPPRETTET",
    sakId: 1,
    kategori: "ARBEID",
    prioritet: "NORMAL",
    steg: "OPPRETTET",
    ytelseTyper: ["SYKEPENGER"],
    ...overrides,
  };
}

async function renderMedRouter(ui: React.ReactNode) {
  const router = createMemoryRouter([{ path: "/", element: ui }], {
    initialEntries: ["/"],
  });
  const resultat = render(<RouterProvider router={router} />);
  await waitFor(() => {});
  return resultat;
}

describe("SakHistorikk", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renderer opprettelseshendelse uten steglinje", async () => {
    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    expect(screen.getByText("Sak opprettet")).toBeDefined();
    expect(screen.queryByText(/Steg:/)).toBeNull();
  });

  it("skjuler utførende på opprettelseshendelsen for migreringssaker", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "MIGRERING_PABEGYNT",
            tidspunkt: "2026-03-31T10:16:00Z",
          }),
          lagBackendHendelse({
            hendelsesType: "SAK_OPPRETTET",
            tidspunkt: "2020-03-31T10:15:00Z",
            opprettetAvNavn: "Ola Nordmann",
          }),
        ]}
      />,
    );

    expect(screen.queryByText("Utført av: Ola Nordmann")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Vis all historikk (2)" }));
    expect(screen.queryByText("Utført av: Ola Nordmann")).toBeNull();
  });

  it("viser både «Opprettet i Watson» med «Automatisk opprettet» og «Sak opprettet» uten aktør for ACCESS_MIGRERING", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "SAK_OPPRETTET",
            tidspunkt: "2020-03-31T10:15:00Z",
            opprettetAvNavn: "ACCESS_MIGRERING",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Opprettet i Watson")).toBeDefined();
    expect(screen.getByText("Utført av: Automatisk opprettet")).toBeDefined();
    expect(screen.getByText("Sak opprettet")).toBeDefined();
    expect(screen.queryByText(/ACCESS_MIGRERING/)).toBeNull();
    expect(screen.getByRole("button", { name: "Vis all historikk (2)" })).toBeDefined();
  });

  it("viser flere filer lastet opp ved opprettelse som ett historikkinnslag", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000003",
            hendelsesType: "FIL_LASTET_OPP",
            opprettetAvNavn: "Ola Nordmann",
            opprettetVedSaksopprettelse: true,
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "FIL_LASTET_OPP",
            opprettetAvNavn: "Ola Nordmann",
            opprettetVedSaksopprettelse: true,
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_OPPRETTET",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Filer lastet opp")).toBeDefined();
    expect(screen.queryByText("Fil lastet opp")).toBeNull();
    expect(screen.getByRole("button", { name: "Vis all historikk (2)" })).toBeDefined();
  });

  it("viser saksredigering med aktøren på nederste linje", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "SAK_REDIGERT",
            beskrivelse: "Kategori og prioritet endret",
            opprettetAvNavn: "Ola Nordmann",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Saksdetaljer oppdatert")).toBeDefined();
    const beskrivelse = screen.getByText("Kategori og prioritet endret");
    const aktør = screen.getByText("Utført av: Ola Nordmann");
    expect(beskrivelse.compareDocumentPosition(aktør) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  });

  it("viser oppgavetype og utførende saksbehandler", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "OPPGAVE_OPPRETTET",
            tittel: "VUR",
            beskrivelse: "OPPGAVE_OPPRETTET",
            opprettetAvNavn: "Ola Nordmann",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Oppgave opprettet")).toBeDefined();
    const type = screen.getByText("Type: Vurder dokument");
    const aktør = screen.getByText("Utført av: Ola Nordmann");
    expect(type.compareDocumentPosition(aktør) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.queryByText("OPPGAVE_OPPRETTET")).toBeNull();
  });

  it("viser historikktidspunkt i norsk tidssone", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[lagBackendHendelse({ tidspunkt: "2026-01-01T10:00:00Z" })]}
      />,
    );

    expect(screen.getByText(/11:00/)).toBeDefined();
  });

  it("renderer avklaringshendelse med oppdatert steg", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "AVKLARING_OPPRETTET",
            steg: "AVSLUTTET",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Avklaring opprettet")).toBeDefined();
    expect(screen.queryByText(/Steg:/)).toBeNull();
  });

  it("renderer beskrivelse for stegendring", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "STATUS_ENDRET",
            steg: "POLITI",
            beskrivelse: "Saken er vurdert og anmeldt",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak til politi")).toBeDefined();
    expect(screen.getByText(/Saken er vurdert og anmeldt – Steg: Politi/)).toBeDefined();
  });

  it("renderer historikk for endret ansvarlig saksbehandler", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "ANSVARLIG_SAKSBEHANDLER_ENDRET",
            berortSaksbehandlerNavn: "Kari Nordmann",
            berortSaksbehandlerNavIdent: "Z123456",
            berortSaksbehandlerEnhet: "Seksjon A",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Ansvarlig saksbehandler endret")).toBeDefined();
    expect(
      screen.getByText(/Ansvarlig saksbehandler: Kari Nordmann \(Z123456\) · Seksjon A/),
    ).toBeDefined();
  });

  it("renderer historikk for fjernet deling", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "DELING_FJERNET",
            berortSaksbehandlerNavn: "Ada Larsen",
            berortSaksbehandlerNavIdent: "Z234567",
            berortSaksbehandlerEnhet: "Seksjon B",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Deling fjernet")).toBeDefined();
    expect(screen.getByText("For: Ada Larsen")).toBeDefined();
  });

  it("renderer sak satt på vent med status uten steglinje", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "SAK_SATT_PA_VENT",
            steg: "UTREDES",
            status: "VENTER_PA_VEDTAK",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak satt på vent")).toBeDefined();
    expect(screen.getByText("På vent: Venter på vedtak")).toBeDefined();
    expect(screen.queryByText(/Steg:/)).toBeNull();
  });

  it("renderer gjenoppta som vanlig gjenopptak for ventesaker", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "SAK_GJENOPPTATT",
            status: "VENTER_PA_VEDTAK",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak gjenopptatt")).toBeDefined();
  });

  it("renderer gjenoppta som tatt ut av bero for bero-saker", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "SAK_GJENOPPTATT",
            status: "I_BERO",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak tatt ut av bero")).toBeDefined();
  });

  it("viser statusendring for SAK_STATUS_ENDRET fra backend", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "AKTIV",
            beskrivelse: "Sakens status eller steg endret",
            tidspunkt: "2026-03-31T11:00:00Z",
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_OPPRETTET",
            steg: "OPPRETTET",
            status: null,
            tidspunkt: "2026-03-31T10:00:00Z",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak til utredning")).toBeDefined();
    expect(screen.getByText("Steg: Utredning")).toBeDefined();
    expect(screen.queryByText("Sakens status eller steg endret")).toBeNull();
    expect(screen.queryByText(/Status: Aktiv/)).toBeNull();
  });

  it("viser overgang til forvaltning med status og steg på hver sin linje", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "FORVALTNING",
            status: "VENTER_PA_VEDTAK",
            beskrivelse: "Sakens status eller steg endret",
            tidspunkt: "2026-03-31T11:00:00Z",
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "AKTIV",
            tidspunkt: "2026-03-31T10:00:00Z",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak til forvaltning")).toBeDefined();
    expect(screen.getByText("Status: Venter på vedtak")).toBeDefined();
    expect(screen.getByText("Steg: Forvaltning")).toBeDefined();
    expect(screen.queryByText("Sakens status eller steg endret")).toBeNull();
  });

  it("viser arbeidsstatusendring for SAK_STATUS_ENDRET når kun blokkering endres", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "I_BERO",
            tidspunkt: "2026-03-31T11:00:00Z",
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "AKTIV",
            tidspunkt: "2026-03-31T10:00:00Z",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak satt i bero")).toBeDefined();
    expect(screen.getByText("Status: I bero")).toBeDefined();
    expect(screen.getAllByText("Steg: Utredning")).toHaveLength(2);
  });

  it("viser gjenopptak for SAK_STATUS_ENDRET når blokkering fjernes", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "AKTIV",
            tidspunkt: "2026-03-31T11:00:00Z",
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "VENTER_PA_VEDTAK",
            tidspunkt: "2026-03-31T10:00:00Z",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak gjenopptatt")).toBeDefined();
    expect(screen.getByText("Status: Aktiv")).toBeDefined();
    expect(screen.getAllByText("Steg: Utredning")).toHaveLength(2);
  });

  it("viser både status- og arbeidsstatusendring når begge endres samtidig for SAK_STATUS_ENDRET", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000002",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "AVSLUTTET",
            status: "AKTIV",
            tidspunkt: "2026-03-31T11:00:00Z",
          }),
          lagBackendHendelse({
            hendelseId: "00000000-0000-4000-8000-000000000001",
            hendelsesType: "SAK_STATUS_ENDRET",
            steg: "UTREDNING",
            status: "I_BERO",
            tidspunkt: "2026-03-31T10:00:00Z",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Sak avsluttet")).toBeDefined();
    expect(screen.getByText("Status: Aktiv")).toBeDefined();
    expect(screen.getByText("Steg: Avsluttet")).toBeDefined();
  });

  it("renderer fritekst for manuelt historikkinnslag", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "MANUELL_HENDELSE",
            tittel: "Ringte bruker",
            beskrivelse: "Avklarte dokumentasjon og neste steg.",
          }),
        ]}
      />,
    );

    expect(screen.getByText("Ringte bruker")).toBeDefined();
    expect(screen.getByText("Avklarte dokumentasjon og neste steg.")).toBeDefined();
  });

  it("setter tidspunkt for nytt historikkinnslag når modalen åpnes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-06T08:15:00"));

    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    vi.setSystemTime(new Date("2026-05-06T09:42:00"));
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});

    expect((screen.getByLabelText("Dato") as HTMLInputElement).value).toBe("06.05.2026");
    expect((screen.getByLabelText("Klokkeslett") as HTMLInputElement).value).toBe("09:42");
  });

  it("viser tegnteller og validerer makslengde for historikktittel", async () => {
    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});

    const tittel = screen.getByLabelText("Tittel") as HTMLInputElement;
    expect(screen.getByText("100 tegn igjen")).toBeDefined();

    fireEvent.change(tittel, { target: { value: "x".repeat(HISTORIKK_TITTEL_MAKS_TEGN + 1) } });
    expect(screen.getByText("1 tegn for mye")).toBeDefined();
    expect(tittel.value).toHaveLength(HISTORIKK_TITTEL_MAKS_TEGN + 1);

    const resultat = historikkSkjema.safeParse({
      tittel: "x".repeat(HISTORIKK_TITTEL_MAKS_TEGN + 1),
      notat: "",
      dato: "01.01.2020",
      tid: "12:00",
    });
    expect(resultat.success).toBe(false);
    if (!resultat.success) {
      expect(resultat.error.issues[0].message).toBe("Maks 100 tegn");
    }
  });

  it("viser 1000 tegn igjen i beskrivelsesfeltet når det er tomt", async () => {
    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});

    expect(screen.getByText(`${HISTORIKK_BESKRIVELSE_MAKS_TEGN} tegn igjen`)).toBeDefined();
    expect(document.querySelector("textarea")).toHaveProperty(
      "maxLength",
      HISTORIKK_BESKRIVELSE_MAKS_TEGN,
    );
  });

  it("skjuler Legg til uten å skjule redigering av eksisterende manuell historikk", async () => {
    await renderMedRouter(
      <SakHistorikk
        redigerbar={true}
        kanLeggeTil={false}
        sakId={1}
        hendelser={[
          lagBackendHendelse({
            hendelsesType: "MANUELL_HENDELSE",
            tittel: "Ringte bruker",
            opprettetAvNavn: "Ola Nordmann",
          }),
        ]}
      />,
    );

    expect(screen.queryByRole("button", { name: "Legg til" })).toBeNull();
    expect(screen.getByRole("button", { name: "Rediger" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Slett" })).toBeDefined();
  });

  it("viser 'Vis all historikk'-knapp uansett antall hendelser", async () => {
    const hendelser = Array.from({ length: 3 }, (_, i) =>
      lagBackendHendelse({
        hendelseId: `00000000-0000-4000-8000-00000000${String(i).padStart(4, "0")}`,
        tidspunkt: `2026-03-${String(20 + i).padStart(2, "0")}T10:00:00Z`,
      }),
    );

    await renderMedRouter(<SakHistorikk redigerbar={true} sakId={1} hendelser={hendelser} />);

    expect(screen.getByRole("button", { name: "Vis all historikk (3)" })).toBeDefined();
  });

  it("har ingen duplikate <form>-id-er når 'Vis all historikk' åpnes", async () => {
    // Regresjonstest for bug: SakHistorikk monterte tidligere sin egen
    // LeggTilHistorikkModal, og VisAllHistorikkModal monterte også sin egen
    // instans når den åpnet. @navikt/ds-react sin Modal-komponent portalerer
    // innholdet til document.body og render det uavhengig av åpen/lukket-
    // state, så begge skjema-instansene havnet i DOM-en samtidig.
    // conform-to-react kobler skjemafelt til <form> via et "form"-attributt
    // som må matche en unik id — duplikate id-er på <form>-elementene fikk
    // nettleseren til å koble skjemafelt til feil form ved innsending, som
    // ga «400 Ugyldig handling» i produksjon.
    //
    // Sjekker kun `form[id]` (ikke alle DOM-id-er) siden det er nettopp
    // skjema-id-en conform bruker til form-attributt-koblingen som var
    // problemet — en bredere sjekk risikerer falske positiver fra andre,
    // ufarlige duplikater.
    //
    // Etter at LeggTilHistorikkModal/RedigerHistorikkModal ble løftet til én
    // delt instans eid av SakHistorikk (i stedet for at både SakHistorikk og
    // VisAllHistorikkModal monterte hver sin), er duplikate id-er strukturelt
    // umulig — denne testen låser fortsatt invarianten som generell vaktpost.
    // (Eksplisitte, stabile useForm-id-er ble senere reintrodusert i begge
    // modaler for konsistens med resten av kodebasen — trygt nå som det kun
    // finnes ett mount-punkt per sakId/hendelseId.)
    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Vis all historikk/ }));
    });
    await waitFor(() => {});

    const formIder = Array.from(document.querySelectorAll("form[id]")).map((el) => el.id);
    const settIder = new Set<string>();
    const duplikater = formIder.filter((id) => {
      if (settIder.has(id)) return true;
      settIder.add(id);
      return false;
    });

    expect(duplikater).toEqual([]);
  });

  it("åpner delt 'Legg til historikkinnslag'-modal fra 'Vis all historikk'", async () => {
    // Verifiserer selve brukerflyten som var brutt: å trykke "Legg til" inne
    // i "Vis all historikk"-modalen skal åpne samme (eneste) instans av
    // LeggTilHistorikkModal som SakHistorikk selv eier — ikke en egen kopi.
    await renderMedRouter(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[lagBackendHendelse()]} />,
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: /Vis all historikk/ }));
    });
    await waitFor(() => {});

    const alleLeggTilKnapper = screen.getAllByRole("button", { name: "Legg til" });
    // Kun én "Legg til"-knapp skal finnes inne i "Vis all historikk"-modalen
    // (den kompakte visningens egen knapp er skjult bak modalen, men fortsatt
    // i DOM-en — vi klikker eksplisitt på den siste, som er inni modalen).
    act(() => {
      fireEvent.click(alleLeggTilKnapper[alleLeggTilKnapper.length - 1]);
    });
    await waitFor(() => {});

    expect(screen.getByText("Legg til historikkinnslag")).toBeDefined();

    // Kun én instans av skjemaet skal finnes i DOM-en.
    expect(screen.getAllByText("Legg til historikkinnslag")).toHaveLength(1);
  });
});

describe("SakHistorikk — feilhåndtering ved lagring", () => {
  async function renderMedAksjon(ui: React.ReactNode, actionResult: unknown) {
    const router = createMemoryRouter(
      [
        {
          path: "/saker/:sakId",
          element: ui,
          action: () => actionResult,
        },
      ],
      { initialEntries: ["/saker/1"] },
    );
    const resultat = render(<RouterProvider router={router} />);
    await waitFor(() => {});
    return resultat;
  }

  const FEILMELDING_STREAMING_BUFFER =
    "Nylig opprettede hendelser kan ikke redigeres eller slettes umiddelbart. " +
    "Dette skyldes en midlertidig begrensning i BigQuery og kan ta opptil 30–90 minutter å løse seg. Prøv igjen senere.";

  it("viser feilmelding og lar 'Legg til'-modalen forbli åpen når lagring feiler (f.eks. 409 fra backend)", async () => {
    await renderMedAksjon(<SakHistorikk redigerbar={true} sakId={1} hendelser={[]} />, {
      ok: false,
      feil: { skjema: [FEILMELDING_STREAMING_BUFFER] },
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});
    act(() => {
      fireEvent.change(screen.getByLabelText("Tittel"), { target: { value: "Ringte bruker" } });
    });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Lagre" }));
    });
    await waitFor(() => {});

    await waitFor(() => {
      expect(screen.getByText(FEILMELDING_STREAMING_BUFFER)).toBeDefined();
    });

    // Modalen skal forbli åpen slik at brukeren ser feilmeldingen og kan
    // prøve igjen — ikke lukkes optimistisk som om lagringen lyktes, og
    // ikke kræsje til en generisk feilside.
    const dialog = screen.getByText("Legg til historikkinnslag").closest("dialog");
    expect(dialog?.open).toBe(true);
  });

  it("lukker 'Legg til'-modalen når lagring lykkes", async () => {
    await renderMedAksjon(<SakHistorikk redigerbar={true} sakId={1} hendelser={[]} />, {
      ok: true,
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});
    act(() => {
      fireEvent.change(screen.getByLabelText("Tittel"), { target: { value: "Ringte bruker" } });
    });

    const dialog = screen.getByText("Legg til historikkinnslag").closest("dialog");
    expect(dialog?.open).toBe(true);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Lagre" }));
    });
    await waitFor(() => {});

    // @navikt/ds-react sin Modal fjerner ikke innholdet fra DOM-en ved
    // lukking (kun native dialog.close()) — sjekk derfor dialog.open
    // fremfor fravær av tekst i DOM-en.
    await waitFor(() => {
      expect(dialog?.open).toBe(false);
    });
  });

  it("viser ikke en gammel feilmelding på nytt når 'Legg til'-modalen åpnes igjen uten nytt forsøk", async () => {
    // Regresjonstest: komponenten forblir montert (eid av SakHistorikk) selv
    // når modalen er lukket, så fetcher.data fra en tidligere feilet
    // innsending kan i prinsippet henge igjen. Feilmeldingen skal derfor
    // kun vises i visningen der den faktisk oppstod — ikke dukke opp igjen
    // ved en senere åpning uten et nytt lagringsforsøk.
    await renderMedAksjon(<SakHistorikk redigerbar={true} sakId={1} hendelser={[]} />, {
      ok: false,
      feil: { skjema: [FEILMELDING_STREAMING_BUFFER] },
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});
    act(() => {
      fireEvent.change(screen.getByLabelText("Tittel"), { target: { value: "Ringte bruker" } });
    });
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Lagre" }));
    });
    await waitFor(() => {});

    await waitFor(() => {
      expect(screen.getByText(FEILMELDING_STREAMING_BUFFER)).toBeDefined();
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Avbryt" }));
    });
    await waitFor(() => {});
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Legg til" }));
    });
    await waitFor(() => {});

    expect(screen.queryByText(FEILMELDING_STREAMING_BUFFER)).toBeNull();
  });

  it("viser feilmelding ved sletting av manuell hendelse i kompakt visning", async () => {
    const hendelse = lagBackendHendelse({
      hendelsesType: "MANUELL_HENDELSE",
      tittel: "Mitt notat",
      opprettetAvNavn: "Ola Nordmann",
    });

    await renderMedAksjon(<SakHistorikk redigerbar={true} sakId={1} hendelser={[hendelse]} />, {
      ok: false,
      feil: { skjema: [FEILMELDING_STREAMING_BUFFER] },
    });

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    });
    await waitFor(() => {});

    await waitFor(() => {
      expect(screen.getByText(FEILMELDING_STREAMING_BUFFER)).toBeDefined();
    });
  });

  it("viser teknisk feil med feil-ID ved sletting, både i kompakt visning og i «Vis all historikk»", async () => {
    const hendelse = lagBackendHendelse({
      hendelsesType: "MANUELL_HENDELSE",
      tittel: "Mitt notat",
      opprettetAvNavn: "Ola Nordmann",
    });

    await renderMedAksjon(
      <SakHistorikk redigerbar={true} sakId={1} hendelser={[hendelse]} />,
      data(
        { ok: false, feil: "Intern feil", feilId: "feil-hist-1", teknisk: true, usikker: false },
        { status: 500 },
      ),
    );

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Slett" }));
    });

    expect(await screen.findByText("Vi fikk ikke slettet hendelsen")).toBeDefined();
    expect(screen.getByText("feil-hist-1")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: /Vis all historikk/ }));
    await waitFor(() => {
      expect(screen.getAllByText("Vi fikk ikke slettet hendelsen")).toHaveLength(2);
    });
  });
});
