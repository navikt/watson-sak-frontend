import { h1, h3, p } from "./node-builders";

type Node = ReturnType<typeof p>;

/** Vedlegg med lovtekstene som gir Nav rett til å hente inn opplysninger, og mottakerens klagerett. */
export function lovtekstVedlegg(): Node[] {
  return [
    h1("Vedlegg: Lovtekster"),
    p("Informasjon om Navs rett til å hente inn opplysninger og deres klagerett."),
    h3("Folketrygdloven § 21-4 første, tredje og sjette ledd"),
    p(
      "Arbeids- og velferdsetaten, Helsedirektoratet eller det organ Helsedirektoratet bestemmer har rett til å innhente de opplysninger som er nødvendige for å kontrollere om vilkårene for en ytelse er oppfylt, vil kunne være oppfylt eller har vært oppfylt i tilbakelagte perioder, eller for å kontrollere utbetalinger etter en direkte oppgjørsordning. Opplysninger kan innhentes fra helsepersonell, andre som yter tjenester forutsatt at de gjør det for trygdens regning, arbeidsgiver, tidligere arbeidsgiver, tilbyder av posttjenester, utdanningsinstitusjon, barnetilsynsordning, offentlig virksomhet, Folkeregisteret, pensjonsinnretning, forsikringsselskap og annen finansinstitusjon og regnskapsfører. Adgangen til å innhente opplysninger etter første og andre punktum omfatter også opplysninger om andre enn stønadstakeren. Arbeids- og velferdsetaten har også rett til å innhente opplysninger fra arbeidsgiver og tidligere arbeidsgiver i forbindelse med utredning og produksjon av statistikk på de områdene etaten administrerer. Den som blir pålagt å gi opplysninger, plikter å gjøre dette uten godtgjørelse.",
    ),
    p("Ved innhenting av opplysninger mv. etter første og andre ledd gjelder reglene i § 21-4 c."),
    p(
      "De som blir pålagt å gi opplysninger, erklæringer og uttalelser, plikter å gjøre dette uten hinder av taushetsplikt.",
    ),
    h3("Folketrygdloven § 21-4 c femte og sjette ledd"),
    p(
      "Reglene om bevisfritak i tvisteloven §§ 22-8 og 22-9 gjelder tilsvarende ved anvendelsen av bestemmelsene i § 21-4 og § 21-4 a første ledd.",
    ),
    p(
      "Opplysninger, uttalelser og erklæringer etter § 21-4 og § 21-4 a første ledd skal gis uten ugrunnet opphold.",
    ),
    h3("Forvaltningsloven § 14 (Saksforberedelse og klage ved pålegg om å gi opplysninger)"),
    p(
      "Blir noen pålagt å gi opplysninger, skal heimelen for pålegget angis. Vedkommende har rett til å klage over pålegget dersom han mener at han ikke har plikt eller lovlig adgang til å gi opplysningene. Han skal gjøres oppmerksom på klageadgangen i forbindelse med pålegget. Klage, som kan være muntlig, må framsettes straks når den pålegget angår er til stede, og ellers innen 3 dager. Dersom vedkommende forvaltningsorgan finner det påtrengende nødvendig for å gjennomføre sine oppgaver etter loven, kan det kreve at opplysningene blir gitt før klagesaken er avgjort.",
    ),
  ];
}
