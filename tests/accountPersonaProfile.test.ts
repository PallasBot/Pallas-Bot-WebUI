import { describe, expect, it } from "vitest";
import {
  accountPersonaPayload,
  manualAccountPersonaProfile,
  updateAccountPersonaAxis,
} from "@/utils/accountPersonaProfile";
import type { PersonaDispositionDraft } from "@/utils/personaDisposition";

const empty = { energy: 0, warmth: 0, mischief: 0, restraint: 0, source: "manual" as const };
const emptyDisposition: PersonaDispositionDraft = { approach: "", initiative: "", conflict: "", do: "", dont: "" };

describe("accountPersonaProfile", () => {
  it("最多保留两个非零倾向", () => {
    const two = updateAccountPersonaAxis(
      updateAccountPersonaAxis(empty, "energy", 0.5),
      "warmth",
      -0.4,
    );
    expect(updateAccountPersonaAxis(two, "mischief", 0.8)).toEqual(two);
    expect(updateAccountPersonaAxis(two, "energy", 0)).toEqual({ ...two, energy: 0 });
  });

  it("从四轴自动气质进入手动，按强度与轴顺序截取两个可编辑轴", () => {
    const automatic = { energy: -0.14, warmth: 0.16, mischief: 0.16, restraint: 0.15, source: "derived" as const };
    expect(manualAccountPersonaProfile(automatic)).toEqual({ ...empty, warmth: 0.2, mischief: 0.2 });
    expect(automatic.energy).toBe(-0.14);
    expect(manualAccountPersonaProfile(null)).toEqual(empty);
  });

  it("普通保存不覆写旧种子或未修改的人格，显式恢复自动仅清除手动四轴", () => {
    expect(accountPersonaPayload(empty, false, false, emptyDisposition, emptyDisposition)).toEqual({});
    expect(accountPersonaPayload(null, false, true, emptyDisposition, emptyDisposition)).toEqual({
      account_profile: null,
    });
    expect(accountPersonaPayload(empty, true, true, emptyDisposition, emptyDisposition)).toEqual({
      account_profile: empty,
    });
    expect(accountPersonaPayload(empty, true, false, { ...emptyDisposition, approach: "先接住再判断" }, emptyDisposition)).toEqual({
      disposition: { version: 1, approach: "先接住再判断", initiative: "", conflict: "", do: [], dont: [] },
    });
  });
});
