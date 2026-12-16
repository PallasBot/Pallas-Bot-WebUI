import { Link } from "react-router-dom";
import { ArrowUpRight, FileText } from "lucide-react";
import { logDiagnosticPath, type LogDiagnosticTopic } from "@/utils/logDiagnostics";

export default function DiagnosticLogLink({
  topic, at, plugin, newTab = false,
}: {
  topic: LogDiagnosticTopic;
  at: number;
  plugin?: string;
  newTab?: boolean;
}) {
  const Icon = newTab ? ArrowUpRight : FileText;
  return (
    <Link to={logDiagnosticPath(topic, at, plugin)}
      target={newTab ? "_blank" : undefined}
      rel={newTab ? "noopener noreferrer" : undefined}
      className="inline-flex min-h-9 max-w-full items-center gap-1 rounded-sm text-sm font-medium text-[var(--accent)] underline-offset-4 hover:underline">
      <Icon size={14} className="shrink-0" aria-hidden />
      查看相关日志{newTab ? <span className="sr-only">（在新标签页打开）</span> : null}
    </Link>
  );
}
