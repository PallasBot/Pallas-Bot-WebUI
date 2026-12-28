export type AiRuntimeUpdateOverviewState = "update_available" | "different" | "current" | "external" | "unknown";

type AiRuntimeUpdateInput = {
  can_update?: boolean;
  has_update?: boolean | null;
  installed_ref?: string | null;
  latest_ref?: string | null;
  deployment?: string;
  layout?: string;
  update_check_error?: string | null;
};

export function aiRuntimeUpdateOverview(input: AiRuntimeUpdateInput): {
  state: AiRuntimeUpdateOverviewState;
  label: string;
  current: string;
  remote: string;
} {
  const current = input.installed_ref || "—";
  const remote = input.latest_ref || "—";
  if (input.deployment === "docker" || input.layout === "docker" || input.layout === "remote") {
    return { state: "external", label: "外部管理", current, remote };
  }
  if (input.update_check_error) return { state: "unknown", label: "待检查", current, remote };
  if (input.has_update === true) {
    if (input.can_update) return { state: "update_available", label: "有更新", current, remote };
    if (current !== "—" && remote !== "—") return { state: "different", label: "提交不同", current, remote };
  }
  if (input.has_update === false && current !== "—" && remote !== "—") {
    return { state: "current", label: "已是最新", current, remote };
  }
  return { state: "unknown", label: "待检查", current, remote };
}

export type ReleaseCheckState = "checking" | "failed" | "stale" | "available" | "current" | "development" | "unknown";

type ReleaseCheckInput = {
  has_update?: boolean | null;
  error?: string | null;
  using_cached_result?: boolean;
  development_build?: boolean | null;
  latest_tag?: string | null;
  current_tag?: string | null;
};

/** 没有检查结果或没有可比版本时，不把默认 false 当成最新。 */
export function releaseCheckState(
  result: ReleaseCheckInput | undefined,
  { checking, failed, development, comparisonRef, currentRef }: {
    checking: boolean; failed: boolean; development?: boolean; comparisonRef?: string; currentRef?: string;
  },
): ReleaseCheckState {
  if (checking) return "checking";
  if (result?.using_cached_result) return "stale";
  if (failed || result?.error) return "failed";
  if (result?.has_update === true) return "available";
  if (development && result?.development_build) return "development";
  const known = (value?: string | null) => Boolean(value?.trim() && !["—", "unknown", "未取得"].includes(value.trim().toLowerCase()));
  if (result?.has_update === false && (known(result.latest_tag) || known(comparisonRef))
    && (known(result.current_tag) || known(currentRef))) return "current";
  return "unknown";
}
