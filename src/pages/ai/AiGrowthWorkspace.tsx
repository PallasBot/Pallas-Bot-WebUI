import { lazy, Suspense } from "react";
import { Brain, GitBranch, GraduationCap, Settings2, Wrench } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeTools from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import "./governance/AiGovernancePage.css";
import "./governance/AiMemoryWorkspace.css";
import { MEMORY_ACTIONS, MEMORY_VIEWS, memoryViewFromSearch } from "./governance/memoryNavigation";

const Learning = lazy(() => import("./governance/GovernanceStyleTab"));
const People = lazy(() => import("./governance/GovernancePeopleTab"));
const Memory = lazy(() => import("./governance/GovernanceMemoryTab"));
const Timeline = lazy(() => import("./governance/MemoryTimelineTab"));

export default function AiGrowthWorkspace({ kind }: { kind: "learning" | "memory" }) {
  const location = useLocation();
  const learning = kind === "learning";
  const memoryView = memoryViewFromSearch(location.search);
  const settingsSearch = new URLSearchParams({ panel: "memory" });
  const currentSearch = new URLSearchParams(location.search);
  for (const key of ["bot", "group"]) {
    const value = currentSearch.get(key);
    if (value) settingsSearch.set(key, value);
  }
  const Icon = learning ? GraduationCap : Brain;
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" data-growth-workspace className="console-hub-page ai-governance-page w-full">
        <PageMasthead
          showNavIcon={false}
          title={<><Icon className="size-[1.1em] shrink-0" aria-hidden />{learning ? "学习" : "记忆"}</>}
          description={learning ? "查看牛牛学到的接话方式，并设置它怎样学习和使用这些表达。" : "查看牛牛从群聊里记住了什么、为什么记住、最近如何变化，并审核或修正。"}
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
            <div className="ai-memory-view-row">
              <nav aria-label="记忆分区" className="seg-tabs--routes ai-growth-tabs ai-memory-scope__tabs">
                {MEMORY_VIEWS.map(({ id, label, to }) => (
                  <Link key={id} id={id === "records" ? "memory-section-episodes" : `memory-section-${id}`}
                    to={aiWorkspaceLink(to, location.pathname, location.search)}
                    aria-current={id === memoryView ? "page" : undefined}
                    className="console-route-link inline-flex min-h-9 items-center px-3 text-sm font-medium">{label}</Link>
                ))}
              </nav>
              <nav aria-label="图谱与维护" className="ai-memory-actions">
                {MEMORY_ACTIONS.map(({ id, label, to }) => {
                  const ActionIcon = id === "graph" ? GitBranch : Wrench;
                  return (
                    <Link key={id} to={aiWorkspaceLink(to, location.pathname, location.search)}
                      aria-current={id === memoryView ? "page" : undefined}
                      className="console-route-link ai-memory-action">
                      <ActionIcon className="size-3.5 shrink-0" aria-hidden />{label}
                    </Link>
                  );
                })}
                <Link to={`/ai/config/dialogue?${settingsSearch.toString()}`}
                  className="console-route-link ai-memory-action ai-memory-view-row__settings">
                  <Settings2 className="size-3.5 shrink-0" aria-hidden />向量设置
                </Link>
              </nav>
            </div>
          </div>
        ) : null}
        <Suspense fallback={<p className="text-sm text-muted-foreground">正在加载…</p>}>
          {learning ? <Learning /> : memoryView === "people" ? <People /> : memoryView === "timeline" ? <Timeline /> : <Memory />}
        </Suspense>
      </div>
    </AiGovernanceScope>
  );
}
