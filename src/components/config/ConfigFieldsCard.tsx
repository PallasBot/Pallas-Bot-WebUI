import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";

/** One surface for ordinary configuration groups; headings and controls stay flat. */
export default function ConfigFieldsCard({ children }: { children: ReactNode }) {
  return (
    <Card className="min-w-0" data-config-fields-card="">
      <CardContent className="min-w-0 p-3 sm:p-5">{children}</CardContent>
    </Card>
  );
}
