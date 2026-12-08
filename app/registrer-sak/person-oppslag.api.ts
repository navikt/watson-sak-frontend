import { getBackendOboToken } from "~/auth/access-token";
import { skalBrukeMockdata } from "~/config/env.server";
import { tekniskFeilResponse } from "~/feilhåndtering/teknisk-feil.server";
import { logger } from "~/logging/logging";
import { getSaksreferanse } from "~/saker/id";
import * as backendApi from "~/saker/api.server";
import { getSaksenhet } from "~/saker/selectors";
import { getStegOgStatusTekst } from "~/saker/visning";
import { hentValgfriTekst } from "~/utils/form-data";
import { formaterFødselsnummer } from "~/utils/string-utils";
import { INGEN_TILGANG_TIL_Å_OPPRETTE_SAK_MELDING } from "./feilmeldinger";
import { slaOppPerson } from "./person-oppslag.mock.server";

export async function action({ request }: { request: Request }) {
  const formData = await request.formData();
  const fnr = (hentValgfriTekst(formData, "fnr") ?? "").replace(/\s/g, "");
  const erFlytting = Boolean(
    hentValgfriTekst(formData, "legacyPid") && hentValgfriTekst(formData, "legacyKilde"),
  );

  if (!fnr || !/^\d{11}$/.test(fnr)) {
    return Response.json({ feil: "Ugyldig fødsels- eller d-nummer" }, { status: 400 });
  }

  try {
    if (skalBrukeMockdata) {
      const resultat = slaOppPerson(request, fnr);
      if (!resultat) {
        return Response.json({ person: null, eksisterendeSaker: [] });
      }
      if (erFlytting && resultat.person?.kanOppretteSak === false) {
        return Response.json({ feil: INGEN_TILGANG_TIL_Å_OPPRETTE_SAK_MELDING }, { status: 403 });
      }
      return Response.json(resultat);
    }

    const token = await getBackendOboToken(request);

    const resultat = await backendApi.slåOppPerson(token, fnr);

    switch (resultat.type) {
      case "success": {
        // Access-flyten skal ikke vise personkort eller saker uten tilgang på gjeldende nummer.
        if (erFlytting && !resultat.person.kanOppretteSak) {
          return Response.json({ feil: INGEN_TILGANG_TIL_Å_OPPRETTE_SAK_MELDING }, { status: 403 });
        }
        let eksisterendeSaker: Array<{
          sakId: string;
          opprettetDato: string;
          personNavn: string;
          saksbehandler: string;
          enhet: string;
          status: string;
        }> = [];

        try {
          // Henter kun første side (maks 100 saker) — brukes til en enkel oversikt over
          // eksisterende saker, ikke en fullstendig paginert visning. Bruker gjeldende
          // ident (ikke søkestrengen `fnr`) slik at søket også finner saker registrert
          // under gjeldende ident selv om det ble søkt med en historisk ident.
          const { items: saker } = await backendApi.søkKontrollsaker(
            token,
            resultat.person.personIdent,
            1,
            100,
          );
          eksisterendeSaker = saker.map((sak) => ({
            sakId: getSaksreferanse(sak.id),
            opprettetDato: sak.opprettet.slice(0, 10),
            personNavn: sak.personNavn ?? resultat.person.navn,
            saksbehandler: sak.saksbehandlere.eier?.navn ?? sak.saksbehandlere.opprettetAv.navn,
            enhet: getSaksenhet(sak) || "Ukjent",
            status: getStegOgStatusTekst(sak),
          }));
        } catch (error) {
          logger.warn("Kunne ikke hente eksisterende saker for person", {
            error,
          });
        }

        return Response.json({
          person: {
            navn: resultat.person.navn,
            personnummer: formaterFødselsnummer(resultat.person.personIdent),
            aktørId: "",
            alder: resultat.person.alder,
            adresseskjermet: resultat.person.adresseskjermet,
            kanOppretteSak: resultat.person.kanOppretteSak,
          },
          eksisterendeSaker,
          // Backend løser alltid opp historiske identer til gjeldende ident (personIdent i
          // responsen) — avviker den fra søket, ble det søkt med en historisk ident.
          søktMedHistoriskIdent: resultat.person.personIdent !== fnr,
        });
      }

      case "ikke-funnet":
        return Response.json({ person: null, eksisterendeSaker: [] });

      case "ingen-tilgang":
        return Response.json({ feil: INGEN_TILGANG_TIL_Å_OPPRETTE_SAK_MELDING }, { status: 403 });

      case "feil":
        return tekniskFeilResponse(new Error(resultat.melding), {
          kontekst: "slå opp person",
          request,
        });
    }
  } catch (feil) {
    return tekniskFeilResponse(feil, { kontekst: "slå opp person", request });
  }
}
