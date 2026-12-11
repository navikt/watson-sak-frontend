import { parseSakId, parseUuid } from "~/saker/sti-param.server";
import { type LoaderFunctionArgs } from "react-router";
import { getBackendOboToken } from "~/auth/access-token";
import { skalBrukeMockdata } from "~/config/env.server";
import * as backendApi from "~/saker/api.server";
import { filtrerFilrespons, skalTvingeNedlasting } from "~/sikkerhet/filnedlasting.server";
import { hentPdfInnhold as hentPdfInnholdMock } from "./mock-data-filer.server";

/**
 * Resource route for PDF-versjonen av en opplastet fil.
 *
 * Backend sjekker lesetilgang og revisjonslogger oppslaget, på samme måte som for originalen.
 * Svaret går gjennom `filtrerFilrespons`, så samme header-allowlist gjelder.
 * `?nedlasting=true` tvinger `attachment` («Last ned som PDF»).
 */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const sakId = parseSakId(params.sakId);
  const filId = parseUuid(params.filId, "filId");
  const tvingNedlasting = skalTvingeNedlasting(request);

  if (!skalBrukeMockdata) {
    const token = await getBackendOboToken(request);
    return await backendApi.lastNedFilSomPdf(token, sakId, filId, { tvingNedlasting });
  }

  return filtrerFilrespons(hentPdfInnholdMock(request, sakId, filId), { tvingNedlasting });
}
