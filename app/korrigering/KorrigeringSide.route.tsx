import { useActionData, useLoaderData } from "react-router";
import { MiljøtilpassetTittel } from "~/layout/MiljøtilpassetTittel";
import { KorrigeringInnhold } from "./KorrigeringInnhold";
import { action, loader } from "./korrigering.server";

export { action, loader };

export default function KorrigeringSide() {
  const { sakId, grunnlag, feil } = useLoaderData<typeof loader>();
  const svar = useActionData<typeof action>();

  return (
    <>
      <MiljøtilpassetTittel>Korriger sak – Watson Sak</MiljøtilpassetTittel>
      <KorrigeringInnhold sakId={sakId} grunnlag={grunnlag} feil={feil} svar={svar} />
    </>
  );
}
