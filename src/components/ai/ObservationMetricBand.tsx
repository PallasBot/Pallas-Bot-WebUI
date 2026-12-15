import type { CSSProperties, ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export type ObservationMetric = { label: string; value: ReactNode; hint?: ReactNode };

export default function ObservationMetricBand({
  title,
  description,
  metrics,
}: {
  title: string;
  description?: string;
  metrics: ObservationMetric[];
}) {
  return (
    <Card>
      <CardHeader className="space-y-1 border-b border-pallas-border/60 p-3 sm:px-5 sm:py-3.5">
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription className="text-xs">{description}</CardDescription>}
      </CardHeader>
      <CardContent className="p-0">
        <dl className="ai-observation-metric-band" style={{ "--observation-metrics": metrics.length } as CSSProperties}>
          {metrics.map(({ label, value, hint }) => (
            <div key={label} className="min-w-0 p-3 sm:px-5 sm:py-4">
              <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
              <dd className="mt-1 break-words text-xl font-semibold leading-tight tabular-nums sm:text-2xl">{value}</dd>
              {hint ? <dd className="mt-1 text-[11px] text-muted-foreground">{hint}</dd> : null}
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
