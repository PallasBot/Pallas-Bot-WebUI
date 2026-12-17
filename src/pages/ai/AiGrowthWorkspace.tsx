import { lazy, Suspense, useEffect, useState } from "react";
import {
  Brain,
  Clock3,
  GitBranch,
  GraduationCap,
  Heart,
  Layers,
  MessageSquare,
  SlidersHorizontal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Navigate, useLocation } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import AiSectionNav from "@/components/ai/AiSectionNav";
import PageMasthead from "@/components/PageMasthead";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import "./governance/AiGovernancePage.css";
import "./governance/AiMemoryWorkspace.css";
import "./governance/AiLearningWorkspace.css";
import type { LearningView } from "./governance/GovernanceStyleTab";
import { MEMORY_SECTIONS, memorySettingsLink, memoryViewFromSearch } from "./governance/memoryNavigation";

const Learning = lazy(() => import("./governance/GovernanceStyleTab"));
const People = lazy(() => import("./governance/GovernancePeopleTab"));
const Memory = lazy(() => import("./governance/GovernanceMemoryTab"));
const Timeline = lazy(() => import("./governance/MemoryTimelineTab"));

const VIEW_ICONS: Record<string, LucideIcon> = {
  records: MessageSquare,
  timeline: Clock3,
  people: Heart,
  preferences: SlidersHorizontal,
  graph: GitBranch,
  maintenance: Wrench,
};

export default function AiGrowthWorkspace({ kind }: { kind: "learning" | "memory" }) {
  const location = useLocation();
  const learning = kind === "learning";
  const [learningView, setLearningView] = useState<LearningView>("results");
  useEffect(() => {
    if (!learning) setLearningView("results");
  }, [learning]);
  const showLearningScope = learningView !== "crossgroup" && learningView !== "sharing";
  const memoryView = memoryViewFromSearch(location.search);

  const Icon = learning ? GraduationCap : Brain;
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" data-growth-workspace className={learning ? "console-hub-page ai-governance-page w-full page-viewport-chain" : "console-hub-page ai-governance-page w-full page-viewport"}>
        <PageMasthead
          showNavIcon={false}
          title={<><Icon className="size-[1.1em] shrink-0" aria-hidden />{learning ? "学习" : "记忆"}</>}
          description={!learning && memoryView === "records" ? "查看记忆来源，审核或修正" : undefined}
          responsiveActions={!learning}
          className={learning ? "ai-learning-workspace__masthead" : undefined}
          actions={learning ? (showLearningScope ? (
            <section aria-label="学习范围" className="ai-learning-workspace__scope">
              <AiGovernanceScopeFields />
            </section>
          ) : null) : (
            <div className="ai-memory-scope min-w-0">
              <AiGovernanceScopeFields />
            </div>
          )}
        />
        {!learning ? (
          <AiSectionNav
            ariaLabel="记忆页面"
            activeId={memoryView}
            items={MEMORY_SECTIONS.map(({ id, label, to }) => ({
              id, label, icon: VIEW_ICONS[id] ?? Layers,
              to: aiWorkspaceLink(to, location.pathname, location.search),
            }))}
            onPrefetch={prefetchRouteChunk}
            className="ai-memory-toolbar"
          />
        ) : null}
        <div className={learning ? "page-viewport-chain" : "page-viewport__body"}>
        <Suspense
          key={learning ? "learning" : memoryView === "people" || memoryView === "timeline" ? memoryView : "memory"}
          fallback={<ConsolePageSkeleton panels={2} />}
        >
          {!learning && memoryView === "settings"
            ? <Navigate to={memorySettingsLink(location.search, location.hash.replace(/^#/, ""))} state={location.state} replace />
            : null}
          {learning ? <Learning view={learningView} setView={setLearningView} /> : memoryView === "settings" ? null : memoryView === "people" ? <People /> : memoryView === "timeline" ? <Timeline /> : <Memory />}
        </Suspense>
        </div>
      </div>
    </AiGovernanceScope>
  );
}
