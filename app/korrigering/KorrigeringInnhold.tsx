import {
  Alert,
  BodyLong,
  BodyShort,
  Button,
  Heading,
  HStack,
  List,
  Radio,
  RadioGroup,
  Textarea,
  TextField,
  VStack,
} from "@navikt/ds-react";
import { useState } from "react";
import { Form, useNavigation } from "react-router";
import { Feilmelding } from "~/feilhåndtering/Feilmelding";
import { Innsendingsfeil } from "~/feilhåndtering/Innsendingsfeil";
import { INNSENDINGSFEIL } from "~/feilhåndtering/feilmeldinger";
import { formaterStatus, formaterSteg } from "~/saker/visning";
import { formaterTidspunkt } from "~/saker/historikk/historikk-utils";
import {
  BEGRUNNELSE_MAKS_LENGDE,
  REFERANSE_MAKS_LENGDE,
  type Korrigering,
  type KorrigeringActionData,
  type Korrigeringsgrunnlag,
  type Resultatfelt,
} from "./types";

const RESULTATFELT: Record<Resultatfelt, string> = {
  UTREDNINGSRESULTAT: "Resultat av utredningen",
  FORVALTNINGSRESULTAT: "Resultat av forvaltningen",
  STRAFFERETTSLIG_VURDERING: "Resultat av den strafferettslige vurderingen",
  POLITIRESULTAT: "Politiets avgjørelse",
  ENDELIG_UTFALL: "Endelig utfall",
  VEDTATT_BELOP: "Vedtatt beløp",
};

type Props = {
  sakId: string | null;
  grunnlag: Korrigeringsgrunnlag | null;
  feil: string | null;
  feilId?: string | null;
  /** Svaret fra action-en. Kan også være et teknisk feilsvar. */
  svar: KorrigeringActionData | unknown;
};

function erSvar(svar: unknown): svar is KorrigeringActionData {
  return !!svar && typeof svar === "object" && "type" in svar;
}

export function KorrigeringInnhold({ sakId, grunnlag, feil, feilId, svar }: Props) {
  const navigation = useNavigation();
  const sender = navigation.state === "submitting";
  const actionData = erSvar(svar) ? svar : null;
  // Skjemaet tømmes bare etter en bekreftet korrigering. ID-en huskes, så senere svar fra
  // forhåndsvisning eller validering ikke endrer nøkkelen og tømmer feltene.
  const korrigeringId =
    actionData?.type === "korrigert"
      ? (actionData.korrigering.korrigeringHendelseId ?? null)
      : null;
  const [sisteKorrigeringId, setSisteKorrigeringId] = useState<string | null>(null);
  if (korrigeringId && korrigeringId !== sisteKorrigeringId) setSisteKorrigeringId(korrigeringId);

  return (
    <VStack gap="space-24" className="max-w-3xl py-6">
      <VStack gap="space-8">
        <Heading level="1" size="large">
          Korriger sak
        </Heading>
        <BodyLong>
          Sett en sak tilbake til et tidligere steg når en saksbehandler har flyttet eller avsluttet
          den ved en feil. Hendelsene som korrigeres, blir stående i historikken, men telles ikke i
          statistikken.
        </BodyLong>
      </VStack>

      <Form method="get">
        <HStack gap="space-8" align="end">
          <TextField
            label="Saks-ID"
            name="sakId"
            defaultValue={sakId ?? ""}
            inputMode="numeric"
            autoComplete="off"
            htmlSize={14}
          />
          <Button type="submit" variant="secondary">
            Hent sak
          </Button>
        </HStack>
      </Form>

      {feil && <Alert variant="error">{feil}</Alert>}
      {feilId && <Feilmelding tittel="Vi fikk ikke hentet saken" feilId={feilId} kanPrøveIgjen />}

      {actionData?.type === "korrigert" && (
        <Alert variant="success" role="status">
          Sak {actionData.korrigering.sakId} er satt tilbake fra{" "}
          {formaterSteg(actionData.korrigering.fraSteg).toLocaleLowerCase("nb-NO")} til{" "}
          {formaterSteg(actionData.korrigering.tilSteg).toLocaleLowerCase("nb-NO")}.
        </Alert>
      )}

      {grunnlag && (
        <Saksgrunnlag
          // Tomt skjema først etter en bekreftet korrigering. Ved versjonskonflikt beholdes feltene.
          key={`${grunnlag.sakId}-${sisteKorrigeringId ?? ""}`}
          grunnlag={grunnlag}
          actionData={actionData}
          svar={svar}
          sender={sender}
        />
      )}
    </VStack>
  );
}

function Saksgrunnlag({
  grunnlag,
  actionData,
  svar,
  sender,
}: {
  grunnlag: Korrigeringsgrunnlag;
  actionData: KorrigeringActionData | null;
  svar: unknown;
  sender: boolean;
}) {
  const [endretEtterForhandsvisning, setEndretEtterForhandsvisning] = useState(false);
  const valideringsfeil = actionData?.type === "valideringsfeil" ? actionData.feil : {};
  const forhandsvisning =
    actionData?.type === "forhandsvisning" &&
    actionData.forhandsvisning.sakId === grunnlag.sakId &&
    !endretEtterForhandsvisning &&
    // Forhåndsvisningen gjelder versjonen den ble laget for. Endres saken, må den lages på nytt.
    actionData.versjon === grunnlag.versjon
      ? actionData.forhandsvisning
      : null;

  return (
    <VStack gap="space-16" as="section" aria-labelledby="sak-overskrift">
      <Heading level="2" size="medium" id="sak-overskrift">
        Sak {grunnlag.sakId}
      </Heading>
      <BodyShort>
        Steg: {formaterSteg(grunnlag.steg)}
        {grunnlag.status && ` · Status: ${formaterStatus(grunnlag.status)}`}
      </BodyShort>

      {grunnlag.sperre ? (
        <Alert variant="warning">{grunnlag.sperre}</Alert>
      ) : grunnlag.muligeMalsteg.length === 0 ? (
        <Alert variant="info">
          Saken har ikke vært i et tidligere steg den kan settes tilbake til.
        </Alert>
      ) : (
        <Form
          method="post"
          onChange={() => setEndretEtterForhandsvisning(true)}
          onSubmit={(event) => {
            const knapp = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
            if (knapp?.value === "forhandsvis") setEndretEtterForhandsvisning(false);
          }}
        >
          <input type="hidden" name="sakId" value={grunnlag.sakId} />
          <input type="hidden" name="versjon" value={grunnlag.versjon} />
          <VStack gap="space-16">
            <RadioGroup
              legend="Sett saken tilbake til"
              name="tilSteg"
              error={valideringsfeil.tilSteg && "Du må velge et steg"}
            >
              {grunnlag.muligeMalsteg.map((steg) => (
                <Radio key={steg} value={steg}>
                  {formaterSteg(steg)}
                </Radio>
              ))}
            </RadioGroup>
            <Textarea
              label="Begrunnelse"
              description="Lagres på saken, men vises ikke i sakshistorikken. Historikken viser korrigeringen som utført av Team Holmes."
              name="begrunnelse"
              maxLength={BEGRUNNELSE_MAKS_LENGDE}
              error={valideringsfeil.begrunnelse}
            />
            <TextField
              label="Referanse til henvendelsen"
              description="For eksempel lenke til tråden i Slack eller saken i Porten."
              name="referanse"
              maxLength={REFERANSE_MAKS_LENGDE}
              autoComplete="off"
              error={valideringsfeil.referanse}
            />
            <TextField
              label="NAV-ident til den som meldte feilen"
              name="meldtAvNavIdent"
              autoComplete="off"
              htmlSize={10}
              error={valideringsfeil.meldtAvNavIdent}
            />
            <div>
              <Button
                type="submit"
                name="handling"
                value="forhandsvis"
                variant="secondary"
                loading={sender}
              >
                Forhåndsvis korrigering
              </Button>
            </div>

            {actionData?.type === "feil" && <Alert variant="error">{actionData.melding}</Alert>}
            <Innsendingsfeil svar={svar} tekster={INNSENDINGSFEIL.endreSteg} />

            {forhandsvisning && <Forhandsvisning korrigering={forhandsvisning} sender={sender} />}
          </VStack>
        </Form>
      )}
    </VStack>
  );
}

function Forhandsvisning({ korrigering, sender }: { korrigering: Korrigering; sender: boolean }) {
  return (
    <VStack
      gap="space-12"
      as="section"
      aria-labelledby="forhandsvisning-overskrift"
      className="rounded-lg border border-ax-border-neutral-subtle p-4"
    >
      <Heading level="3" size="small" id="forhandsvisning-overskrift">
        Dette skjer når du korrigerer
      </Heading>
      <BodyShort>
        Saken går fra {formaterSteg(korrigering.fraSteg).toLocaleLowerCase("nb-NO")} til{" "}
        {formaterSteg(korrigering.tilSteg).toLocaleLowerCase("nb-NO")}
        {korrigering.nyStatus &&
          `, med status ${formaterStatus(korrigering.nyStatus).toLocaleLowerCase("nb-NO")}`}
        .
      </BodyShort>
      <Heading level="4" size="xsmall">
        Hendelser som tas ut av statistikken
      </Heading>
      <List as="ul" size="small">
        {korrigering.korrigerteHendelser.map((hendelse) => (
          <List.Item key={hendelse.hendelseId}>
            {formaterTidspunkt(hendelse.tidspunkt)}:{" "}
            {hendelse.hendelsestype === "SAK_RESULTAT_ENDRET"
              ? "resultat endret"
              : `${formaterSteg(hendelse.gammeltSteg).toLocaleLowerCase("nb-NO")} til ${formaterSteg(hendelse.nyttSteg).toLocaleLowerCase("nb-NO")}`}
          </List.Item>
        ))}
      </List>
      {korrigering.nullstilteResultater.length > 0 && (
        <>
          <Heading level="4" size="xsmall">
            Resultater som fjernes fra saken
          </Heading>
          <List as="ul" size="small">
            {korrigering.nullstilteResultater.map((felt) => (
              <List.Item key={felt}>{RESULTATFELT[felt]}</List.Item>
            ))}
          </List>
        </>
      )}
      <div>
        <Button type="submit" name="handling" value="korriger" loading={sender}>
          Korriger saken
        </Button>
      </div>
    </VStack>
  );
}
