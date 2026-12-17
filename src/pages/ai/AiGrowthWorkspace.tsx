import { lazy, Suspense } from "react";
import {
  Brain,
  Clock3,
  GitBranch,
  GraduationCap,
  Heart,
  Layers,
  MessageSquare,
  Settings2,
  SlidersHorizontal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import AiGovernanceScopeFields from "@/components/ai/AiGovernanceScopeFields";
import ChromeField, { ChromeOptionLabel } from "@/components/ChromeField";
import ChromeTools, { CHROME_SELECT_TRIGGER } from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { aiWorkspaceLink } from "@/config/aiWorkspaceNav";
import "./governance/AiGovernancePage.css";
import "./governance/AiMemoryWorkspace.css";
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
  settings: Settings2,
};

export default function AiGrowthWorkspace({ kind }: { kind: "learning" | "memory" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const learning = kind === "learning";
  const memoryView = memoryViewFromSearch(location.search);
  const activeView = MEMORY_VIEWS.find((item) => item.id === memoryView);
  const toolValue = memoryView === "graph" || memoryView === "maintenance" ? memoryView : "";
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
            learning ? (
              <Link className="console-route-link inline-flex min-h-9 items-center px-2.5 text-sm"
                to={aiWorkspaceLink("/ai/memory", location.pathname, location.search)}>
                查看记忆
              </Link>
            ) : (
              <>
                <div className="ai-memory-scope min-w-0">
                  <AiGovernanceScopeFields />
                </div>
                <Link className="console-route-link inline-flex min-h-9 items-center px-2.5 text-sm"
                  to={aiWorkspaceLink("/ai/learning", location.pathname, location.search)}>
                  查看学习
                </Link>
              </>
            )
          }
        />
        {!learning ? (
          <ChromeTools wrapOnNarrow className="ai-memory-toolbar">
            <ChromeField label="查看" icon={Layers} className="shrink-0">
              <Select
                value={activeView?.id ?? ""}
                onValueChange={(value) => {
                  const target = MEMORY_VIEWS.find((item) => item.id === value);
                  if (target) navigate(aiWorkspaceLink(target.to, location.pathname, location.search));
                }}
              >
                <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="记忆页面">
                  <SelectValue placeholder="选择查看内容" />
                </SelectTrigger>
                <SelectContent align="start">
                  {MEMORY_VIEWS.map(({ id, label }) => {
                    const ItemIcon = VIEW_ICONS[id] ?? Layers;
                    return (
                      <SelectItem key={id} value={id}>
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
                  if (value === "settings") {
                    navigate(`/ai/config/dialogue?${settingsSearch.toString()}`);
                    return;
                  }
                  const target = MEMORY_ACTIONS.find((item) => item.id === value);
                  if (target) navigate(aiWorkspaceLink(target.to, location.pathname, location.search));
                }}
              >
                <SelectTrigger className={CHROME_SELECT_TRIGGER} aria-label="记忆维护工具">
                  <SelectValue placeholder="选择维护工具" />
                </SelectTrigger>
                <SelectContent align="start">
                  {MEMORY_ACTIONS.map(({ id, label }) => {
                    const ItemIcon = TOOL_ICONS[id] ?? Wrench;
                    return (
                      <SelectItem key={id} value={id}>
                        <ChromeOptionLabel icon={ItemIcon}>{label}</ChromeOptionLabel>
                      </SelectItem>
                    );
                  })}
                  <SelectItem value="settings">
                    <ChromeOptionLabel icon={TOOL_ICONS.settings}>向量设置</ChromeOptionLabel>
                  </SelectItem>
                </SelectContent>
              </Select>
            </ChromeField>
          </ChromeTools>
        ) : null}
        <Suspense fallback={<p className="text-sm text-muted-foreground">正在加载…</p>}>
          {learning ? <Learning /> : memoryView === "people" ? <People /> : memoryView === "timeline" ? <Timeline /> : <Memory />}
        </Suspense>
      </div>
    </AiGovernanceScope>
  );
}
