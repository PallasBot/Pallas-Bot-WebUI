import type { AccountPersonaAxis, AccountPersonaProfile } from "@/api/pallasTypes";
import {
  serializePersonaDisposition,
  type PersonaDispositionDraft,
} from "@/utils/personaDisposition";

export const ACCOUNT_PERSONA_AXES: AccountPersonaAxis[] = ["energy", "warmth", "mischief", "restraint"];

export const EMPTY_ACCOUNT_PERSONA_PROFILE: AccountPersonaProfile = {
  energy: 0,
  warmth: 0,
  mischief: 0,
  restraint: 0,
  source: "manual",
};

/** 从自动气质转入手动时，仅保留最明显的两个倾向，按轴顺序处理同权重。 */
export function manualAccountPersonaProfile(profile: AccountPersonaProfile | null): AccountPersonaProfile {
  if (!profile) return { ...EMPTY_ACCOUNT_PERSONA_PROFILE };
  const axes = [...ACCOUNT_PERSONA_AXES].sort((a, b) => Math.abs(profile[b]) - Math.abs(profile[a]));
  const next = { ...EMPTY_ACCOUNT_PERSONA_PROFILE };
  for (const axis of axes.slice(0, 2)) {
    const rounded = Math.round(Math.max(-1, Math.min(1, profile[axis])) * 10) / 10;
    next[axis] = rounded || 0;
  }
  return next;
}

export function updateAccountPersonaAxis(
  profile: AccountPersonaProfile,
  axis: AccountPersonaAxis,
  rawValue: number,
): AccountPersonaProfile {
  const value = Math.max(-1, Math.min(1, Number.isFinite(rawValue) ? rawValue : 0));
  const otherActive = ACCOUNT_PERSONA_AXES.filter(
    (candidate) => candidate !== axis && profile[candidate] !== 0,
  ).length;
  if (value !== 0 && otherActive >= 2 && profile[axis] === 0) return profile;
  return { ...profile, [axis]: value, source: "manual" };
}

/** 只写实际调整的字段。旧 seed / seed_override 由 Bot 兼容读取，不在 WebUI 重写。 */
export function accountPersonaPayload(
  profile: AccountPersonaProfile | null,
  manual: boolean,
  profileEdited: boolean,
  disposition: PersonaDispositionDraft,
  originalDisposition: PersonaDispositionDraft,
): {
  account_profile?: AccountPersonaProfile | null;
  disposition?: Record<string, unknown>;
} {
  const next = serializePersonaDisposition(disposition);
  const previous = serializePersonaDisposition(originalDisposition);
  return {
    ...(profileEdited ? { account_profile: manual ? profile : null } : {}),
    ...(JSON.stringify(next) !== JSON.stringify(previous) ? { disposition: next } : {}),
  };
}
