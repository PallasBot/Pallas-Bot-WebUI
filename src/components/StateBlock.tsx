import type { ReactNode } from "react";
import { ConsoleBlockSkeleton } from "@/components/ConsolePageSkeleton";

export default function StateBlock({
  loading,
  error,
  empty,
  emptyText = "暂无数据",
  children,
}: {
  loading?: boolean;
  error?: unknown;
  empty?: boolean;
  emptyText?: string;
  children: ReactNode;
}) {
  if (loading) return <ConsoleBlockSkeleton lines={3} label="加载中" />;
  if (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return <p role="alert" className="min-w-0 text-sm text-destructive [overflow-wrap:anywhere]">加载失败：{msg}</p>;
  }
  if (empty) return <p role="status" className="min-w-0 text-sm text-muted-foreground [overflow-wrap:anywhere]">{emptyText}</p>;
  return <>{children}</>;
}
