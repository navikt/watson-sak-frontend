import type { DokumentInnhold } from "~/saker/filer/typer";
import { lovtekstVedlegg } from "./lovtekster";
import {
  celle,
  dokumentHeader,
  h1,
  h2,
  mal,
  p,
  pMedVariabler,
  rad,
  oppstilling,
  ul,
  variabel,
} from "./node-builders";

/** Brev til arbeidsgiver med pålegg om å sende opplysninger, jf. folketrygdloven § 21-4. */
export function innhentingsbrevmal(): DokumentInnhold {
  return mal([
    dokumentHeader("Innhentingsbrev"),
    oppstilling(
      rad(celle("Til:"), celle("[arbeidsgiver]")),
      rad(celle("Deres ref.:"), celle("")),
      rad(celle("Vår ref.:"), celle(pMedVariabler(variabel("saksnummer")))),
      rad(celle("Vår dato:"), celle(pMedVariabler(variabel("dagens-dato")))),
    ),

    h1("Dere må sende oss opplysninger"),
    pMedVariabler("Gjelder: ", variabel("navn"), ", ", variabel("fødselsnummer")),
    p("Vi kontrollerer retten til stønader og utbetalinger fra Nav."),
    pMedVariabler(
      "Alt 1: ",
      variabel("navn"),
      " er registrert i Arbeidsgiver- og arbeidstakerregisteret som ansatt hos dere fra [dato] til [dato].",
    ),
    pMedVariabler(
      "Alt 2: Vi har opplysninger om at dere har utbetalt lønn til / innrapportert lønn på ",
      variabel("navn"),
      " i perioden [dato – dato].",
    ),
    pMedVariabler(
      "Alt 3: Vi har opplysninger om at ",
      variabel("navn"),
      " arbeider / har arbeidet hos dere i perioden [dato – dato].",
    ),

    h2("Dette må dere sende oss"),
    p("Vi ber om følgende opplysninger for perioden [dato – dato]:"),
    ul([
      "start- og eventuell sluttdato for ansettelsen",
      "arbeidsavtaler",
      "oversikt over faste stillingsprosenter i perioden",
      "timelister ved timelønn, eventuelt annen dokumentasjon som viser hvor mange timer han eller hun har jobbet hver uke eller dag",
      "lønnsslipper",
      "oversikt over feriedager og annet fravær – lønnede fraværsdager må spesifiseres",
      "oversikt over sykedager – lønnede sykedager må spesifiseres",
    ]),
    p(
      "[Legg til kulepunkter som gjelder spesielle yrkesgrupper, for eksempel taxi, offshore, lærere eller permitterte.]",
    ),
    p("Oppgi navn og telefonnummer til en kontaktperson i virksomheten når dere svarer."),
    p("Dere må sende oss opplysningene innen [dato]."),

    h2("Slik sender dere opplysningene"),
    p("Send dokumentasjonen til:"),
    pMedVariabler("Nav kontroll ", variabel("avdeling")),
    p("[postboks]"),
    p("[postnummer og sted]"),

    h2("Vi har rett til å hente inn opplysningene"),
    p(
      "Vi har rett til å hente inn disse opplysningene etter folketrygdloven § 21-4. Dette gjelder selv om opplysningene er taushetsbelagte.",
    ),

    h2("Dere har rett til å klage"),
    p(
      "Hvis dere mener at dere ikke har plikt til å gi oss opplysningene, kan dere klage innen tre dager fra dere fikk dette brevet. Dette følger av forvaltningsloven § 14.",
    ),

    h2("Har dere spørsmål?"),
    pMedVariabler(
      "Hvis dere har spørsmål eller noe er uklart, ta kontakt med ",
      variabel("saksbehandler"),
      " på telefon [telefonnummer].",
    ),
    p("Vennlig hilsen"),
    pMedVariabler("Nav kontroll ", variabel("avdeling")),
    pMedVariabler(variabel("saksbehandler")),

    lovtekstVedlegg(),
  ]);
}
