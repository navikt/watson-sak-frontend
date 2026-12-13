import {
  ArrowRightLeftIcon,
  BarChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CogIcon,
  FilesIcon,
  HouseIcon,
  InboxDownIcon,
  PersonIcon,
  PlusCircleIcon,
  WrenchIcon,
} from "@navikt/aksel-icons";
import { Tooltip } from "@navikt/ds-react";
import { useState, type ComponentType } from "react";
import { NavLink } from "react-router";
import { useInnloggetBruker } from "~/auth/innlogget-bruker";
import { migreringErÅpen } from "~/migrering/miljo";
import { skalBrukeMockdataForMiljø } from "~/config/backend-config";
import { FeatureFlagg } from "~/feature-toggling/featureflagg";
import { useEnkeltFeatureFlagg } from "~/feature-toggling/useFeatureFlagg";
import { useMiljø } from "~/miljø/useMiljø";
import { usePreferences } from "~/preferanser/PreferencesContext";
import { RouteConfig } from "~/routeConfig";
import { InnstillingerModal } from "./InnstillingerModal";

type Lenke = {
  to: string;
  label: string;
  icon: ComponentType<{ fontSize: string; "aria-hidden": boolean }>;
};

const lenker: Lenke[] = [
  { to: RouteConfig.INDEX, label: "Oversikt", icon: HouseIcon },
  { to: RouteConfig.MINE_SAKER, label: "Mine saker", icon: PersonIcon },
  { to: RouteConfig.FORDELING, label: "Ufordelte saker", icon: ArrowRightLeftIcon },
  { to: RouteConfig.ALLE_SAKER, label: "Alle saker", icon: FilesIcon },
  {
    to: RouteConfig.REGISTRER_SAK,
    label: "Opprett sak",
    icon: PlusCircleIcon,
  },
  { to: RouteConfig.STATISTIKK, label: "Statistikk", icon: BarChartIcon },
  { to: RouteConfig.MIGRERING, label: "Flytt fra Access", icon: InboxDownIcon },
  { to: RouteConfig.KORRIGERING, label: "Korriger sak", icon: WrenchIcon },
];

export function AppSidebar() {
  const bruker = useInnloggetBruker();
  const { preferences, oppdaterPreference } = usePreferences();
  const [erInnstillingerApne, setErInnstillingerApne] = useState(false);

  const erKollapset = preferences.sidebarKollapset;
  const miljø = useMiljø();
  const korrigeringErPå = useEnkeltFeatureFlagg(FeatureFlagg.KORRIGERING);
  const synligeLenker = lenker.filter(
    (lenke) =>
      (!bruker.erLesebruker ||
        (lenke.to !== RouteConfig.REGISTRER_SAK && lenke.to !== RouteConfig.MIGRERING)) &&
      (lenke.to !== RouteConfig.MIGRERING ||
        (miljø && (migreringErÅpen(miljø) || skalBrukeMockdataForMiljø(miljø)))) &&
      (lenke.to !== RouteConfig.KORRIGERING || (bruker.kanKorrigere === true && korrigeringErPå)),
  );

  const toggleSidebar = () => {
    oppdaterPreference("sidebarKollapset", !preferences.sidebarKollapset);
  };

  return (
    <>
      <nav
        id="sidebar-nav"
        aria-label="Hovedmeny"
        className={`shrink-0 border-r border-ax-border-neutral-subtle bg-ax-bg-neutral-soft flex flex-col transition-[width] duration-200 ease-in-out ${
          erKollapset ? "w-16" : "w-56"
        }`}
      >
        <ul className="flex flex-col list-none m-0 p-0 pt-4 flex-1">
          {synligeLenker.map(({ to, label, icon: Icon }) => {
            const lenkInnhold = (
              <NavLink
                to={to}
                end={to === RouteConfig.INDEX}
                className={({ isActive }) =>
                  `flex items-center py-3 text-base no-underline overflow-hidden transition-colors border-l-4 ${
                    isActive
                      ? "bg-ax-bg-accent-soft text-ax-text-accent font-semibold border-ax-border-accent"
                      : "text-ax-text-neutral hover:bg-ax-bg-neutral-moderate-hover border-transparent"
                  }`
                }
              >
                <span className="flex items-center justify-center w-[calc(4rem-4px)] shrink-0">
                  <Icon fontSize="1.5rem" aria-hidden={true} />
                </span>
                <span
                  className={`whitespace-nowrap transition-opacity duration-200 ${
                    erKollapset ? "opacity-0" : "opacity-100"
                  }`}
                >
                  {label}
                </span>
              </NavLink>
            );

            return (
              <li key={to}>
                {erKollapset ? (
                  <Tooltip content={label} placement="right">
                    <span>{lenkInnhold}</span>
                  </Tooltip>
                ) : (
                  lenkInnhold
                )}
              </li>
            );
          })}
        </ul>
        <div className="sticky bottom-0 p-2 flex flex-col justify-start gap-2 pl-[calc((4rem-2.5rem)/2)] bg-ax-bg-neutral-soft">
          <Tooltip content="Innstillinger" placement="right">
            <button
              type="button"
              aria-label="Innstillinger"
              onClick={() => setErInnstillingerApne(true)}
              className="flex items-center justify-center w-10 h-10 rounded-full border border-ax-border-neutral-subtle bg-ax-bg-neutral-soft text-ax-text-neutral hover:bg-ax-bg-neutral-moderate-hover transition-colors cursor-pointer"
            >
              <CogIcon fontSize="1.5rem" title="Innstillinger" />
            </button>
          </Tooltip>
          <Tooltip content={erKollapset ? "Vis meny" : "Skjul meny"} placement="right">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={erKollapset ? "Vis meny" : "Skjul meny"}
              aria-expanded={!erKollapset}
              aria-controls="sidebar-nav"
              className="flex items-center justify-center w-10 h-10 rounded-full border border-ax-border-neutral-subtle bg-ax-bg-neutral-soft text-ax-text-neutral hover:bg-ax-bg-neutral-moderate-hover transition-colors cursor-pointer"
            >
              {erKollapset ? (
                <ChevronRightIcon fontSize="1.5rem" title="Vis meny" />
              ) : (
                <ChevronLeftIcon fontSize="1.5rem" title="Skjul meny" />
              )}
            </button>
          </Tooltip>
        </div>
      </nav>
      <InnstillingerModal
        erApen={erInnstillingerApne}
        onClose={() => setErInnstillingerApne(false)}
        preferences={preferences}
        onPreferenceChange={oppdaterPreference}
      />
    </>
  );
}
