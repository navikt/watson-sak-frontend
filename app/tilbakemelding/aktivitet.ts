import { z } from "zod";

export const BrukerAktivitetSchema = z.object({
  harEgneSaker: z.boolean(),
  harOpprettetSak: z.boolean(),
  harFlyttetSak: z.boolean(),
});

export type BrukerAktivitet = z.infer<typeof BrukerAktivitetSchema>;

export const INGEN_BRUKERAKTIVITET: BrukerAktivitet = {
  harEgneSaker: false,
  harOpprettetSak: false,
  harFlyttetSak: false,
};

export const MOCK_BRUKERAKTIVITET: BrukerAktivitet = {
  harEgneSaker: true,
  harOpprettetSak: true,
  harFlyttetSak: true,
};
