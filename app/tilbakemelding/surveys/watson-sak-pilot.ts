import type { SurveyDocumentV1 } from "@navikt/lumi-survey";

/**
 * Survey-definisjon eksportert fra Lumi Surveyverksted:
 * «Watson Sak er lansert! – versjon 1» (surveyId: watson-sak-pilot).
 */
export const watsonSakPilotSurvey = {
  authoringSchemaVersion: 1,
  pages: [
    {
      id: "opplevelse",
      questions: [
        {
          id: "rating",
          prompt: "Hvordan er førsteinntrykket ditt av Watson Sak?",
          required: true,
          type: "rating",
          variant: "emoji",
        },
        {
          id: "kommentar",
          maxLength: 1000,
          minRows: 4,
          prompt: "Noe mer du vil legge til?",
          required: false,
          type: "text",
          visibleIf: {
            operator: "EXISTS",
            questionId: "rating",
          },
        },
      ],
    },
  ],
  type: "rating",
} satisfies SurveyDocumentV1;
