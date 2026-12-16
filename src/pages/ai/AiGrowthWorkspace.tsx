import { lazy, Suspense } from "react";
import { Brain, GraduationCap } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeTools from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import "./governance/AiGovernancePage.css";
import "./governance/AiMemoryWorkspace.css";

const Learning = lazy(() => import("./governance/GovernanceStyleTab"));
const People = lazy(() => import("./governance/GovernancePeopleTab"));
const Memory = lazy(() => import("./governance/GovernanceMemoryTab"));

export default function AiGrowthWorkspace({ kind }: { kind: "learning" | "memory" }) {
  const location = useLocation();
  const learning = kind === "learning";
  const people = new URLSearchParams(location.search).get("view") === "people";
  const Icon = learning ? GraduationCap : Brain;
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" data-growth-workspace className="console-hub-page ai-governance-page w-full">
        <PageMasthead
          showNavIcon={false}
          title={<><Icon className="size-[1.1em] shrink-0" aria-hidden />{learning ? "学习" : "记忆"}</>}
          description={learning ? "查看牛牛学到的接话方式，并设置它怎样学习和使用这些表达。" : "查看选定群聊的记忆、偏好与人物关系。"}
          responsiveActions
          actions={
            <Link className="console-route-link inline-flex min-h-9 items-center px-2.5 text-sm"
              to={aiWorkspaceLink(learning ? "/ai/memory" : "/ai/learning", location.pathname, location.search)}>
              {learning ? "查看记忆" : "查看学习"}
            </Link>
          }
        />
        {!learning ? (
          <div className="ai-growth-toolbar">
            <ChromeTools wrapOnNarrow className="ai-memory-scope">
              <AiGovernanceScopeFields />
            </ChromeTools>
            <nav aria-label="记忆分区" className="seg-tabs--routes ai-growth-tabs ai-memory-scope__tabs">
              {[
                { label: "群记忆", to: "/ai/memory", active: !people },
                { label: "人物与关系", to: "/ai/memory?view=people", active: people },
                { label: "记忆与向量设置", to: "/ai/config/dialogue?panel=memory", active: false },
              ].map(({ label, to, active }) => (
                <Link key={to} to={aiWorkspaceLink(to, location.pathname, location.search)} aria-current={active ? "page" : undefined}
                  className="console-route-link inline-flex min-h-9 items-center px-3 text-sm font-medium">{label}</Link>
              ))}
            </nav>
          </div>
        ) : null}
        <Suspense fallback={<p className="text-sm text-muted-foreground">正在加载…</p>}>
          {learning ? <Learning /> : people ? <People /> : <Memory />}
        </Suspense>
      </div>
    </AiGovernanceScope>
  );
}
