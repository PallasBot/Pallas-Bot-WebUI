import { Link } from "react-router-dom";
import { useAiWorkspaceLink } from "@/components/ai/AiWorkspaceNavigation";

export default function SectionLink({ to, label }: { to: string; label: string }) {
  const workspaceLink = useAiWorkspaceLink();
  return (
    <div className="mt-4 text-xs">
      <Link to={workspaceLink(to)} className="console-route-link underline underline-offset-2">{label}</Link>
    </div>
  );
}
