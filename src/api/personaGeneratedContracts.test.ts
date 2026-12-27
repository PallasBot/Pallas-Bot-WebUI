import { describe, expect, expectTypeOf, it } from "vitest";
import type { components, paths } from "./generated/pallasConsoleOpenapi";

type PersonaObserve = components["schemas"]["_PersonaObserveData"];
type PersonaObserveResponse =
  paths["/pallas/api/common-config/llm/persona-observe"]["get"]["responses"][200]["content"]["application/json"];

describe("persona generated contracts", () => {
  it("覆盖 persona observe 的 account profile", () => {
    expectTypeOf<PersonaObserveResponse>().toEqualTypeOf<
      components["schemas"]["_ApiOkResponse__PersonaObserveData_"]
    >();
    const data = {
      group_id: 42,
      bots: [
        {
          account: 100,
          group_style_enabled: true,
          account_profile: {
            energy: 0.5,
            warmth: 0,
            mischief: 0,
            restraint: -0.25,
            source: "manual",
          },
          base: {},
        },
      ],
    } satisfies PersonaObserve;

    expect(data.bots[0].account_profile.source).toBe("manual");
  });

});
