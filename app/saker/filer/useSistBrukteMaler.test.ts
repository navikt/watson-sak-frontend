import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useSistBrukteMaler } from "./useSistBrukteMaler";

const NØKKEL = "watson:sist-brukte-maler";

describe("useSistBrukteMaler", () => {
  beforeEach(() => window.localStorage.clear());

  it("legger nyeste valg først, fjerner duplikater og husker maks tre", () => {
    const { result } = renderHook(() => useSistBrukteMaler());

    act(() => result.current.registrer({ malId: "purrebrev", erStraffesak: false }));
    act(() => result.current.registrer({ malId: "arbeid", erStraffesak: true }));
    act(() => result.current.registrer({ malId: "utland", erStraffesak: false }));
    act(() => result.current.registrer({ malId: "purrebrev", erStraffesak: false }));
    act(() => result.current.registrer({ malId: "innhentingsbrev", erStraffesak: false }));

    expect(result.current.sistBrukte).toEqual([
      { malId: "innhentingsbrev", erStraffesak: false },
      { malId: "purrebrev", erStraffesak: false },
      { malId: "utland", erStraffesak: false },
    ]);
  });

  it("ignorerer ugyldige og ukjente lagrede verdier", () => {
    window.localStorage.setItem(
      NØKKEL,
      JSON.stringify([
        { malId: "finnes-ikke", erStraffesak: false },
        "tull",
        { malId: "arbeid", erStraffesak: false },
      ]),
    );

    const { result } = renderHook(() => useSistBrukteMaler());

    expect(result.current.sistBrukte).toEqual([{ malId: "arbeid", erStraffesak: false }]);
  });

  it("tåler ødelagt JSON", () => {
    window.localStorage.setItem(NØKKEL, "{");
    const { result } = renderHook(() => useSistBrukteMaler());
    expect(result.current.sistBrukte).toEqual([]);
  });
});

describe("useSistBrukteMaler med arvede nøkler", () => {
  it("ignorerer mal-ID-er som bare finnes på prototypen", () => {
    window.localStorage.setItem(
      "watson:sist-brukte-maler",
      JSON.stringify([{ malId: "toString", erStraffesak: false }]),
    );
    const { result } = renderHook(() => useSistBrukteMaler());
    expect(result.current.sistBrukte).toEqual([]);
  });
});
