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
} {
  if (!response || typeof response !== "object") {
    return { message: `${savedMessage}，运行状态未知`, failed: false };
  }

  const application = (response as { application?: unknown }).application;
  if (!application || typeof application !== "object") {
    return { message: `${savedMessage}，运行状态未知`, failed: false };
  }

  const { saved, runtime_status } = application as {
    saved?: unknown;
    runtime_status?: unknown;
  };
  if (saved !== true || !isConfigRuntimeStatus(runtime_status)) {
    return { message: `${savedMessage}，运行状态未知`, failed: false };
  }

  switch (runtime_status) {
    case "applied":
      return { message: `${savedMessage}，已生效`, failed: false };
    case "restart_required":
      return { message: `${savedMessage}，重启后生效`, failed: false };
    case "reload_failed":
      return { message: `${savedMessage}，但未能更新当前运行的配置`, failed: true };
    default:
      return { message: `${savedMessage}，运行状态未知`, failed: false };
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
