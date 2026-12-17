import type { DokumentInnhold } from "~/saker/filer/typer";
import { lovtekstVedlegg } from "./lovtekster";
import {
  brevTilEksternHeader,
  celle,
  h1,
  h2,
  mal,
  p,
  pMedVariabler,
  rad,
  oppstilling,
  variabel,
} from "./node-builders";

type Node = ReturnType<typeof p>;

/** Saksbehandler beholder hjemmelen som passer og sletter den andre. */
function velgHjemmel(): Node[] {
  return [
    p("[Velg ett alternativ:]"),
    p(
      "Vi har rett til å innhente disse opplysningene etter folketrygdloven § 21-4 første, tredje og sjette ledd.",
    ),
    p(
      "Vi har rett til å innhente disse opplysningene etter folketrygdloven § 21-4 a første og tredje ledd.",
    ),
  ];
}

function rettTilÅKlage(): Node[] {
  return [
    h2("Du/Dere har rett til å klage"),
    p(
      "Du/Dere kan klage på dette pålegget om utlevering av opplysninger. Fristen for å klage er senest tre dager fra dere fikk brevet. Dette går fram av forvaltningsloven § 14.",
    ),
    p(
      "Nav kan veilede deg/dere på telefon om hvordan du/dere sender en klage. Kontakt oss hvis du/dere trenger hjelp.",
    ),
    p("Hvis du/dere sender klage i posten, må du/dere signere klagen."),
    p("Mer informasjon om klagerettigheter finner du/dere på nav.no/klagerettigheter."),
  ];
}

function harDuSpørsmål(informasjonslenke = "nav.no"): Node[] {
  return [
    h2("Har du/dere spørsmål?"),
    p(`Du/Dere finner mer informasjon på ${informasjonslenke}.`),
    p("På nav.no/kontakt kan dere chatte eller skrive til oss."),
    p(
      "Hvis dere ikke finner svar på nav.no, kan dere ringe oss på telefon 55 55 33 33, hverdager 09.00–15.00.",
    ),
  ];
}

function signatur(): Node[] {
  return [
    p("Vennlig hilsen"),
    pMedVariabler("Nav kontroll ", variabel("avdeling")),
    pMedVariabler(variabel("saksbehandler")),
    p("[tittel]"),
  ];
}

const FRIST_TO_UKER =
  "Du/Dere må sende oss opplysningene per post innen to uker fra dere fikk brevet.";

/** Pålegg til Arbeidstilsynet om å sende opplysninger om en virksomhet. */
export function innhentingArbeidstilsynetMal(): DokumentInnhold {
  return mal([
    brevTilEksternHeader(),
    h1("Du/Dere må sende oss opplysninger"),
    p(
      "Nav kontroll undersøker om utbetalinger fra Nav er korrekte. I den forbindelse trenger vi opplysninger om",
    ),
    oppstilling(
      rad(celle("Navn på virksomhet:"), celle("")),
      rad(celle("Org.nr.:"), celle("")),
      rad(celle("Periode:"), celle("")),
    ),
    p("[Hvilke opplysninger vi trenger.]"),
    p(
      "Dere må sende oss disse opplysningene innen [dato]. Hvis dere sender opplysningene via Altinn, ber vi dere merke svaret med vår referanse og sende til org.nr. [kontrollenhetens org.nr.].",
    ),
    velgHjemmel(),

    h2("Frist for å svare oss"),
    p(`${FRIST_TO_UKER} Ta kontakt hvis noe er uklart.`),

    rettTilÅKlage(),
    harDuSpørsmål(),
    signatur(),
  ]);
}

/** Pålegg til bostyrer om å sende innberetningene for et konkursbo. */
export function innhentingBostyrerMal(): DokumentInnhold {
  return mal([
    brevTilEksternHeader(),
    h1("Du/Dere må sende oss opplysninger"),
    p(
      "Nav kontroll undersøker om utbetalinger fra Nav er korrekte. I den forbindelse trenger vi sluttinnberetningen og den midlertidige innberetningen for konkursbo med organisasjonsnummer [org.nr.].",
    ),
    velgHjemmel(),

    h2("Frist for å svare oss"),
    p(`${FRIST_TO_UKER} Ta kontakt hvis noe er uklart.`),

    rettTilÅKlage(),
    harDuSpørsmål(),
    signatur(),
  ]);
}

/** Pålegg om utskrift av inn- og utreisedatoer fra Grense- og territorialkontrollsystemet (GTK). */
export function innhentingGrensekontrollMal(): DokumentInnhold {
  return mal([
    brevTilEksternHeader(),
    h1("Du/Dere må sende oss opplysninger"),
    pMedVariabler(
      "Nav kontroll undersøker om utbetalinger fra Nav er korrekte. I den forbindelse trenger vi en utskrift fra Grense- og territorialkontrollsystemet (GTK) med inn- og utreisedatoer i perioden [dato – dato] for ",
      variabel("navn"),
      ", fødselsnummer ",
      variabel("fødselsnummer"),
      ".",
    ),
    velgHjemmel(),

    h2("Frist for å svare oss"),
    p(
      `${FRIST_TO_UKER} Vi ber dere merke svaret med vår referanse. Ta kontakt hvis noe er uklart.`,
    ),

    rettTilÅKlage(),
    harDuSpørsmål("nav.no/[snarvei-til-aktuelt-område]"),
    signatur(),
  ]);
}

/** Første påminnelse når mottakeren ikke har svart på et innhentingsbrev. */
export function purrebrevMal(): DokumentInnhold {
  return mal([
    brevTilEksternHeader(),
    h1("Påminnelse – du/dere må sende oss opplysninger"),
    pMedVariabler(
      "Vi minner om vårt brev av [dato] som vi ikke kan se å ha fått svar på. I brevet ba vi om opplysninger om ",
      variabel("navn"),
      ".",
    ),
    p("Vi ber om at dere sender oss opplysningene vi ba om. Se vedlagt brev."),
    velgHjemmel(),

    h2("Frist for å svare oss"),
    p(FRIST_TO_UKER),

    rettTilÅKlage(),
    harDuSpørsmål(),
    signatur(),

    p("Vedlegg:"),
    p("Brev av [dato]"),
    p(
      "Kopi av relevante bestemmelser [legges ved til alle mottakere unntatt offentlige virksomheter]",
    ),
    lovtekstVedlegg(),
  ]);
}

/** Andre påminnelse, med varsel om at Nav kan anmelde mottakeren, jf. ftrl. § 25-12. */
export function purrebrevNr2Mal(): DokumentInnhold {
  return mal([
    brevTilEksternHeader(),
    h1("Andre påminnelse – du/dere må sende oss opplysninger"),
    p("Vi minner om våre brev av [dato] og [dato] som vi ikke kan se å ha fått svar på."),
    p("Vi ber om at dere sender oss opplysningene vi ba om. Se vedlagte brev."),
    velgHjemmel(),

    h2("Frist for å svare oss"),
    p("Vi ber om at du/dere svarer innen [dato]."),
    p(
      "Det går fram av folketrygdloven § 25-12 andre ledd at det er straffbart å unnlate å gi opplysninger til Nav når du/dere er pålagt å gjøre det. Hvis du/dere ikke svarer innen fristen, kan vi vurdere å anmelde deg/dere til politiet.",
    ),

    rettTilÅKlage(),
    harDuSpørsmål("nav.no/[snarvei-til-aktuelt-område]"),
    signatur(),

    p("Vedlegg:"),
    p("Brev av [dato]"),
    p("Purrebrev av [dato]"),
    p(
      "Kopi av relevante bestemmelser [legges ved til alle mottakere unntatt offentlige virksomheter]",
    ),
    lovtekstVedlegg(),
  ]);
}
