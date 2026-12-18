import {
  createContext,
  useContext,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { useSearchParams } from "react-router-dom";

type ScopeUpdateOptions = { replace?: boolean };

export type AiObservationScope = {
  botId: string;
  groupId: string;
  setBotId: (value: string, options?: ScopeUpdateOptions) => void;
  setGroupId: (value: string, options?: ScopeUpdateOptions) => void;
};

const AiObservationScopeContext = createContext<AiObservationScope | null>(null);

export function AiObservationScopeProvider({ children }: { children: ReactNode }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const botId = searchParams.get("bot") || "";
  const groupId = searchParams.get("group") || "";
  const setScopeParam = useCallback(
    (key: "bot" | "group", value: string, options?: ScopeUpdateOptions) => {
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          const normalized = value.trim();
          if (next.get("tab") === "media" && normalized !== (previous.get(key) || "")) next.delete("request");
          if (normalized) next.set(key, normalized);
          else next.delete(key);
          return next;
        },
        { replace: options?.replace ?? false },
      );
    },
    [setSearchParams],
  );
  const setBotId = useCallback(
    (value: string, options?: ScopeUpdateOptions) => setScopeParam("bot", value, options),
    [setScopeParam],
  );
  const setGroupId = useCallback(
    (value: string, options?: ScopeUpdateOptions) => setScopeParam("group", value, options),
    [setScopeParam],
  );
  const value = useMemo(
    () => ({ botId, groupId, setBotId, setGroupId }),
    [botId, groupId, setBotId, setGroupId],
  );
  return (
    <AiObservationScopeContext.Provider value={value}>{children}</AiObservationScopeContext.Provider>
  );
}

export function useAiObservationScope(): AiObservationScope {
  const ctx = useContext(AiObservationScopeContext);
  if (!ctx) {
    throw new Error("useAiObservationScope must be used within AiObservationScopeProvider");
  }
  return ctx;
}

/** 解析为 API 用数字：空 / 非法 → null；群允许 0（私聊）。 */
export function parseScopeBotId(raw: string): number | null {
  const value = String(raw || "").trim();
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function parseScopeGroupId(raw: string): number | null {
  const t = String(raw || "").trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
