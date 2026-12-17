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
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import ConsolePageSkeleton from "@/components/ConsolePageSkeleton";
import { prefetchRouteChunk } from "@/utils/prefetchRoute";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import "./governance/AiGovernancePage.css";
import "./governance/AiMemoryWorkspace.css";
import "./governance/AiLearningWorkspace.css";
import type { LearningView } from "./governance/GovernanceStyleTab";
import { MEMORY_ACTIONS, MEMORY_VIEWS, memoryViewFromSearch } from "./governance/memoryNavigation";

const Learning = lazy(() => import("./governance/GovernanceStyleTab"));
const People = lazy(() => import("./governance/GovernancePeopleTab"));
const Memory = lazy(() => import("./governance/GovernanceMemoryTab"));
const Timeline = lazy(() => import("./governance/MemoryTimelineTab"));

const VIEW_ICONS: Record<string, LucideIcon> = {
  records: MessageSquare,
  timeline: Clock3,
  people: Heart,
  preferences: SlidersHorizontal,
};

const TOOL_ICONS: Record<string, LucideIcon> = {
  graph: GitBranch,
  maintenance: Wrench,
};

export default function AiGrowthWorkspace({ kind }: { kind: "learning" | "memory" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const learning = kind === "learning";
  const [learningView, setLearningView] = useState<LearningView>("results");
  useEffect(() => {
    if (!learning) setLearningView("results");
  }, [learning]);
  const showLearningScope = learningView !== "crossgroup" && learningView !== "sharing";
  const memoryView = memoryViewFromSearch(location.search);
  const activeView = MEMORY_VIEWS.find((item) => item.id === memoryView);
  const toolValue = memoryView === "graph" || memoryView === "maintenance" ? memoryView : "";
  const Icon = learning ? GraduationCap : Brain;
  return (
    <AiGovernanceScope>
      <div data-ui-zone="ai-governance" data-growth-workspace className={learning ? "console-hub-page ai-governance-page w-full page-viewport-chain" : "console-hub-page ai-governance-page w-full page-viewport"}>
        <PageMasthead
          showNavIcon={false}
          title={<><Icon className="size-[1.1em] shrink-0" aria-hidden />{learning ? "学习" : "记忆"}</>}
          description={learning ? "学习接话方式与使用设置" : "查看记忆来源，审核或修正"}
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
          <ChromeTools wrapOnNarrow className="ai-memory-toolbar">
            <ChromeField label="查看" icon={Layers} className="shrink-0">
              <Select
                value={activeView?.id ?? ""}
                onValueChange={(value) => {
                  const target = MEMORY_VIEWS.find((item) => item.id === value);
                  if (target) {
                    const href = aiWorkspaceLink(target.to, location.pathname, location.search);
                    prefetchRouteChunk(href);
                    navigate(href);
                  }
                }}
              >
                <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="记忆页面">
                  <SelectValue placeholder="选择查看内容" />
                </SelectTrigger>
                <SelectContent align="start">
                  {MEMORY_VIEWS.map(({ id, label, to }) => {
                    const ItemIcon = VIEW_ICONS[id] ?? Layers;
                    return (
                      <SelectItem key={id} value={id} onPointerMove={() => prefetchRouteChunk(to)} onFocus={() => prefetchRouteChunk(to)}>
                        <ChromeOptionLabel icon={ItemIcon}>{label}</ChromeOptionLabel>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </ChromeField>
            <ChromeField label="工具" icon={Wrench} className="shrink-0">
              <Select
                value={toolValue}
                onValueChange={(value) => {
                  const target = MEMORY_ACTIONS.find((item) => item.id === value);
                  if (target) {
                    const href = aiWorkspaceLink(target.to, location.pathname, location.search);
                    prefetchRouteChunk(href);
                    navigate(href);
                  }
                }}
              >
                <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="记忆维护工具">
                  <SelectValue placeholder="选择维护工具" />
                </SelectTrigger>
                <SelectContent align="start">
                  {MEMORY_ACTIONS.map(({ id, label, to }) => {
                    const ItemIcon = TOOL_ICONS[id] ?? Wrench;
                    return (
                      <SelectItem key={id} value={id} onPointerMove={() => prefetchRouteChunk(to)} onFocus={() => prefetchRouteChunk(to)}>
                        <ChromeOptionLabel icon={ItemIcon}>{label}</ChromeOptionLabel>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </ChromeField>
          </ChromeTools>
        ) : null}
        <div className={learning ? "page-viewport-chain" : "page-viewport__body"}>
        <Suspense
          key={learning ? "learning" : memoryView === "people" || memoryView === "timeline" ? memoryView : "memory"}
          fallback={<ConsolePageSkeleton panels={2} />}
        >
          {!learning && memoryView === "settings" ? <Navigate to="/ai/config/memory" replace /> : null}
          {learning ? <Learning view={learningView} setView={setLearningView} /> : memoryView === "settings" ? null : memoryView === "people" ? <People /> : memoryView === "timeline" ? <Timeline /> : <Memory />}
        </Suspense>
        </div>
      </div>
    </AiGovernanceScope>
  );
}
