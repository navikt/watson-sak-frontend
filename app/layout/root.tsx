import { useEffect } from "react";
import { Outlet, useLoaderData } from "react-router";
import "~/globals.css";
import { settFellesSporingsdata } from "~/analytics/analytics";
import { skalPolleBackendHelse } from "~/config/backend-config";
import { BackendHelsesjekk } from "~/monitorering/BackendHelsesjekk";
import { useFaro } from "~/monitorering/faro";
import { Versjonsvarsling } from "~/versjonsvarsling/Versjonsvarsling";

import { HtmlRamme } from "./HtmlRamme";
import type { rootLoader } from "./loader.server";

export default function Root() {
  const { envs, initialPreferences, user } = useLoaderData<typeof rootLoader>();
  useFaro();
  useEffect(() => {
    // Enheten er en grov gruppe (Øst, Vest, Analyse osv.). Send aldri navIdent eller navn.
    settFellesSporingsdata({ enhet: user.enhet || "ukjent" });
  }, [user.enhet]);
  return (
    <HtmlRamme
      initialPreferences={initialPreferences}
      miljø={envs.miljø}
      umamiSiteId={envs.umamiSiteId}
      sporingScriptUrl={envs.sporingScriptUrl}
    >
      <BackendHelsesjekk aktiv={skalPolleBackendHelse(envs.miljø)} />
      <Versjonsvarsling gjeldendeVersjon={envs.appversjon} />
      <Outlet />
    </HtmlRamme>
  );
}
