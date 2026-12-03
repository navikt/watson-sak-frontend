import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, unstable_useRoute, useNavigate } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { useAlleFeatureFlagg } from "~/feature-toggling/useFeatureFlagg";
import { INGEN_BRUKERAKTIVITET } from "./aktivitet";
import { lumiLagringsnokkel } from "./undersokelser";
import { LumiUndersokelser } from "./LumiUndersokelser";
import { TilbakemeldingProvider, useTilbakemelding } from "./TilbakemeldingContext";

vi.mock("react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router")>();
  return { ...actual, unstable_useRoute: vi.fn() };
});

vi.mock("~/feature-toggling/useFeatureFlagg", () => ({
  useAlleFeatureFlagg: vi.fn(),
}));

vi.mock("@navikt/lumi-survey", () => ({
  LumiSurveyDock: (props: Record<string, unknown>) => (
    <div data-testid="lumi-undersokelse" data-props={JSON.stringify(props)}>
      {String(props.surveyId)}
    </div>
  ),
}));

const surveyId = "watson-sak-pilot";
const aktivBruker = {
  harEgneSaker: true,
  harOpprettetSak: false,
  harFlyttetSak: false,
};

function lagFeatureFlagg(undersokelsePa: boolean): Record<FeatureFlagg, boolean> {
  return Object.fromEntries(
    Object.values(FeatureFlagg).map((flagg) => [
      flagg,
      flagg === FeatureFlagg.LUMI_UNDERSOKELSE && undersokelsePa,
    ]),
  ) as Record<FeatureFlagg, boolean>;
}

function ApneUndersokelseKnapp() {
  const { apneUndersokelse } = useTilbakemelding();
  return <button onClick={() => apneUndersokelse(surveyId)}>Åpne undersøkelsen</button>;
}

function NavigerTilSakKnapp() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/saker/456")}>Gå til saken</button>;
}

function renderKomponent(pathname = "/", medManuellApning = false) {
  return render(
    <MemoryRouter initialEntries={[pathname]}>
      <TilbakemeldingProvider>
        {medManuellApning && <ApneUndersokelseKnapp />}
        <NavigerTilSakKnapp />
        <LumiUndersokelser />
      </TilbakemeldingProvider>
    </MemoryRouter>,
  );
}

function lesProps() {
  return JSON.parse(screen.getByTestId("lumi-undersokelse").getAttribute("data-props") ?? "{}") as {
    behavior: Record<string, unknown>;
    transport: { endpoint: string };
  };
}

describe("LumiUndersokelser", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(useAlleFeatureFlagg).mockReturnValue(lagFeatureFlagg(true));
    (unstable_useRoute as ReturnType<typeof vi.fn>).mockReturnValue({
      loaderData: { brukerAktivitet: aktivBruker },
    });
  });

  it("viser undersøkelsen automatisk på hovedmenyen når flagget er på og brukeren er aktiv", async () => {
    renderKomponent();

    expect((await screen.findByTestId("lumi-undersokelse")).textContent).toContain(surveyId);
    expect(lesProps()).toMatchObject({
      behavior: {
        storageStrategy: "localStorage",
        dismissCooldownDays: 0,
        hideMinimizedButton: true,
        collectLocation: false,
      },
      transport: { endpoint: "/api/lumi/feedback" },
    });
  });

  it("skjuler undersøkelsen på en enkeltsak", async () => {
    renderKomponent("/saker/123");

    await waitFor(() => expect(screen.queryByTestId("lumi-undersokelse")).toBeNull());
  });

  it("skjuler undersøkelsen når Unleash-flagget er av", async () => {
    vi.mocked(useAlleFeatureFlagg).mockReturnValue(lagFeatureFlagg(false));
    renderKomponent();

    await waitFor(() => expect(screen.queryByTestId("lumi-undersokelse")).toBeNull());
  });

  it("viser ikke undersøkelsen automatisk etter at den er avvist", async () => {
    window.localStorage.setItem("lumi-dismissed-watson-sak-pilot", "avvist");
    renderKomponent();

    await waitFor(() => expect(screen.queryByTestId("lumi-undersokelse")).toBeNull());
  });

  it("viser ikke undersøkelsen automatisk uten brukeraktivitet", async () => {
    (unstable_useRoute as ReturnType<typeof vi.fn>).mockReturnValue({
      loaderData: { brukerAktivitet: INGEN_BRUKERAKTIVITET },
    });
    renderKomponent();

    await waitFor(() => expect(screen.queryByTestId("lumi-undersokelse")).toBeNull());
  });

  it("viser undersøkelsen manuelt på en enkeltsak selv om den tidligere var avvist", async () => {
    window.localStorage.setItem(lumiLagringsnokkel(surveyId), "avvist");
    renderKomponent("/saker/123", true);

    fireEvent.click(screen.getByRole("button", { name: "Åpne undersøkelsen" }));

    expect((await screen.findByTestId("lumi-undersokelse")).textContent).toContain(surveyId);
    expect(window.localStorage.getItem(lumiLagringsnokkel(surveyId))).toBeNull();
  });

  it("lukker en manuelt åpnet undersøkelse når pathname endres", async () => {
    renderKomponent("/saker/123", true);

    fireEvent.click(screen.getByRole("button", { name: "Åpne undersøkelsen" }));
    await screen.findByTestId("lumi-undersokelse");

    fireEvent.click(screen.getByRole("button", { name: "Gå til saken" }));

    await waitFor(() => expect(screen.queryByTestId("lumi-undersokelse")).toBeNull());
  });
});
