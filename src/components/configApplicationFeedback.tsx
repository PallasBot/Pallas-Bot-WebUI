export type ConfigRuntimeStatus = "applied" | "restart_required" | "reload_failed" | "unknown";

function isConfigRuntimeStatus(value: unknown): value is ConfigRuntimeStatus {
  return value === "applied"
    || value === "restart_required"
    || value === "reload_failed"
    || value === "unknown";
}

export function configApplicationMessage(response: unknown, savedMessage: string): {
  message: string;
  failed: boolean;
  persistent: boolean;
} {
  const saved = { message: savedMessage, failed: false, persistent: false };
  if (!response || typeof response !== "object" || !("application" in response)) {
    // Older APIs acknowledge the write without reporting a runtime application result.
    return saved;
  }

  const application = (response as { application?: unknown }).application;
  if (!application || typeof application !== "object") {
    return { message: `${savedMessage}，运行状态未知`, failed: false, persistent: true };
  }

  const { saved: confirmed, runtime_status } = application as {
    saved?: unknown;
    runtime_status?: unknown;
  };
  if (confirmed === false) {
    return { message: "配置保存结果未能确认，请刷新核对", failed: true, persistent: true };
  }
  if (confirmed !== true || !isConfigRuntimeStatus(runtime_status)) {
    return { message: `${savedMessage}，运行状态未知`, failed: false, persistent: true };
  }

  switch (runtime_status) {
    case "applied":
      return { message: `${savedMessage}，已生效`, failed: false, persistent: false };
    case "restart_required":
      return { message: `${savedMessage}，重启后生效`, failed: false, persistent: true };
    case "reload_failed":
      return { message: `${savedMessage}，但未能更新当前运行的配置`, failed: true, persistent: true };
    default:
      return saved;
  }
}

export function ConfigApplicationFeedback({
  message,
  failed = false,
}: {
  message: string;
  failed?: boolean;
}) {
  return (
    <p
      className={
        failed
          ? "alert alert--err"
          : "rounded-md border border-pallas-border bg-pallas-muted/30 px-3 py-2 text-sm text-foreground"
      }
      role={failed ? "alert" : "status"}
      aria-live={failed ? "assertive" : "polite"}
    >
      {message}
    </p>
  );
}
