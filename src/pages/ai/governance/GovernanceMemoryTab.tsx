import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import {
  Brain,
  ChevronRight,
  Database,
  Download,
  Ellipsis,
  GitBranch,
  GitBranchPlus,
  Globe,
  Layers,
  MessageSquare,
  Pencil,
  Plus,
  Save,
  Search,
  Snowflake,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Undo2,
  Upload,
  Wrench,
} from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchConversationKernelMemoryPreferences,
  fetchConversationKernelMidTerm,
  postConversationKernelMemory,
  postConversationKernelMemoryClear,
  postConversationKernelMemoryCorrect,
  postConversationKernelMemoryDelete,
  postConversationKernelMemoryLifecycle,
  postConversationKernelMemoryPreference,
} from "@/api/fullConsole";
import {
  fetchMemoryGraph,
  fetchMemoryGraphCategories,
  fetchMemoryGraphEdges,
  fetchMemoryGraphEntities,
  fetchMemoryGraphEpisodes,
  fetchMemoryGraphExport,
  fetchMemoryGraphHierStatus,
  fetchMemoryGraphScopes,
  fetchMemoryGraphStats,
  fetchMemoryGraphTrash,
  postMemoryGraphCategory,
  postMemoryGraphCategoryDelete,
  postMemoryGraphClear,
  postMemoryGraphEdge,
  postMemoryGraphEdgeDelete,
  postMemoryGraphEdgeRestore,
  postMemoryGraphEntity,
  postMemoryGraphEntityDelete,
  postMemoryGraphExtract,
  postMemoryGraphHierRebuild,
  postMemoryGraphImport,
  postMemoryGraphSearch,
  postMemoryGraphTrashPurge,
  postMemoryGraphTrashRestore,
  type MemoryCategory,
  type MemoryEpisode,
  type MemoryGraphStats,
} from "@/api/memoryGraphApi";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import MemoryForceGraph, { memoryNodeKindLabel } from "@/components/ai/MemoryForceGraph";
import { CHROME_SEARCH_INPUT } from "@/components/ChromeTools";
import IconStatCard from "@/components/IconStatCard";
import StateBlock from "@/components/StateBlock";
import TruncatedText from "@/components/TruncatedText";
import { Button } from "@/components/ui/button";
import CopyIconButton from "@/components/CopyIconButton";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

type TabId =
  | "overview"
  | "graph"
  | "episodes"
  | "entities"
  | "edges"
  | "categories"
  | "trash"
  | "import"
  | "scopes"
  | "preferences";

const MEMORY_TAB_IDS: readonly TabId[] = [
  "overview", "graph", "episodes", "entities", "edges", "categories", "trash", "import", "scopes", "preferences",
];

function memoryTabFromParams(params: URLSearchParams): TabId {
  const panel = params.get("panel");
  if (MEMORY_TAB_IDS.includes(panel as TabId)) return panel as TabId;
  const view = params.get("view");
  if (view === "preferences") return "preferences";
  if (view === "graph") return "graph";
  if (view === "maintenance") return "overview";
  return "episodes";
}

const MEMORY_SECTIONS = [
  {
    label: "记忆查询", icon: Database,
    tabs: [{ id: "episodes", label: "记忆查询" }],
  },
  {
    label: "高级维护", icon: Wrench,
    tabs: [
      { id: "overview", label: "分层与抽取" },
      { id: "preferences", label: "偏好与摘要" },
      { id: "graph", label: "图谱视图" },
      { id: "entities", label: "实体" },
      { id: "edges", label: "关系" },
      { id: "categories", label: "分类" },
      { id: "trash", label: "回收站" },
      { id: "import", label: "导入与导出" },
      { id: "scopes", label: "记忆范围" },
    ],
  },
] as const satisfies ReadonlyArray<{
  label: string;
  icon: typeof Database;
  tabs: ReadonlyArray<{ id: TabId; label: string }>;
}>;

const MEMORY_RECORD_TYPES = [
  { id: "all", label: "全部记录" },
  { id: "episodes", label: "记忆条目" },
  { id: "entities", label: "实体" },
  { id: "edges", label: "关系" },
] as const;

type MemoryRecordType = (typeof MEMORY_RECORD_TYPES)[number]["id"];

type ReadableRecord = {
  kind: string;
  id: string;
  title?: string;
  content: string;
  source?: string;
  sourceGroup?: number;
  time?: string;
  keywords?: string;
  editableEpisodeId?: number;
};

function episodeRecord(item: MemoryEpisode): ReadableRecord {
  const id = Number(item.id);
  return {
    kind: "记忆条目",
    id: item.id,
    content: item.content,
    source: item.source,
    sourceGroup: item.group_id,
    time: formatTs(item.updated_at ?? item.created_at),
    keywords: item.keywords,
    editableEpisodeId: Number.isSafeInteger(id) && id > 0 ? id : undefined,
  };
}

function relativeTimeAgo(raw: string | number | null | undefined): string {
  if (!raw) return "";
  const ts = Number(raw);
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const sec = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (sec < 60) return "刚刚";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day} 天前`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month} 个月前`;
  return `${Math.floor(month / 12)} 年前`;
}

function formatTs(ts?: number | null): string {
  if (!ts) return "—";
  try {
    return new Date(ts * 1000).toLocaleString();
  } catch {
    return String(ts);
  }
}

function groupCategoriesByLayer(items: MemoryCategory[]): { layer: number; items: MemoryCategory[] }[] {
  const map = new Map<number, MemoryCategory[]>();
  for (const c of items) {
    const layer = num(c.layer, 1);
    const list = map.get(layer) ?? [];
    list.push(c);
    map.set(layer, list);
  }
  return [...map.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([layer, list]) => ({ layer, items: list }));
}

function notifyOk(message: string) {
  pushConsoleToast(message, "ok");
}

function notifyErr(message: string) {
  pushConsoleToast(message || "操作失败", "err");
}

/** 无群号时，条目按机器人汇总；图谱仍使用独立的全局范围。 */
export default function GovernanceMemoryTab() {
  const { scope } = useAiGovernanceScope();
  const [params, setParams] = useSearchParams();
  const tab = memoryTabFromParams(params);
  const setTab = (nextTab: TabId) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (nextTab === "episodes") {
        next.delete("view");
        next.delete("panel");
      } else {
        const view = nextTab === "preferences" ? "preferences"
          : nextTab === "graph" || nextTab === "entities" || nextTab === "edges" || nextTab === "categories" ? "graph"
            : "maintenance";
        next.set("view", view);
        if ((view === "graph" && nextTab === "graph") || (view === "preferences" && nextTab === "preferences") ||
            (view === "maintenance" && nextTab === "overview")) next.delete("panel");
        else next.set("panel", nextTab);
      }
      return next;
    });
  };
  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;

  if (bot <= 0) {
    return <p className="text-sm text-muted-foreground">请先选择机器人。</p>;
  }
  // Keep drafts, search results and pending dialogs isolated by Bot and group.
  return <MemoryWorkspace key={`${bot}:${group ?? "global"}`} bot={bot} group={group} tab={tab} setTab={setTab} />;
}

function MemoryWorkspace({ bot, group, tab, setTab }: {
  bot: number;
  group: number | null;
  tab: TabId;
  setTab: (tab: TabId) => void;
}) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const section = MEMORY_SECTIONS.find(({ tabs }) => tabs.some(({ id }) => id === tab)) ?? MEMORY_SECTIONS[0];
  const [episodeQuery, setEpisodeQuery] = useState("");
  const [entityQuery, setEntityQuery] = useState("");
  const episodeFilter = useDeferredValue(episodeQuery.trim());
  const entityFilter = useDeferredValue(entityQuery.trim());
  const [recordType, setRecordType] = useState<MemoryRecordType>("episodes");
  const [composeOpen, setComposeOpen] = useState(false);
  const [openRecord, setOpenRecord] = useState<ReadableRecord | null>(null);
  const recordTrigger = useRef<HTMLButtonElement | null>(null);
  const [draft, setDraft] = useState("");
  const [episodeDraft, setEpisodeDraft] = useState<string | null>(null);
  const [episodeEditError, setEpisodeEditError] = useState("");
  const editorInput = useRef<HTMLTextAreaElement>(null);
  const editAction = useRef<HTMLButtonElement>(null);
  const rowMenuTriggers = useRef(new Map<string, HTMLButtonElement>());
  const focusReadAction = useRef(false);
  const isEditingEpisode = episodeDraft != null;
  useEffect(() => {
    if (isEditingEpisode) editorInput.current?.focus();
    else if (focusReadAction.current) {
      focusReadAction.current = false;
      editAction.current?.focus();
    }
  }, [isEditingEpisode]);
  const [prefRule, setPrefRule] = useState("");
  const [entityName, setEntityName] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryLayer, setCategoryLayer] = useState("1");
  const [importJson, setImportJson] = useState("");
  const [exportJson, setExportJson] = useState("");
  const [edgeFact, setEdgeFact] = useState("");
  const [edgeSource, setEdgeSource] = useState("");
  const [edgeTarget, setEdgeTarget] = useState("");
  const [includeInvalidEdges, setIncludeInvalidEdges] = useState(false);
  const [searchHits, setSearchHits] = useState<{
    query: string;
    episodes: { id: string; content: string; source?: string; group_id?: number }[];
    entities: { id: string; name: string; summary?: string }[];
    edges: { id: string; fact: string }[];
  } | null>(null);

  const statsQ = useQuery({
    queryKey: ["memory-graph-stats", bot || null, group],
    enabled: tab === "episodes" || tab === "overview" || tab === "categories",
    queryFn: () => fetchMemoryGraphStats({ botId: bot, groupId: group }),
  });
  const graphQ = useQuery({
    queryKey: ["memory-graph", bot || null, group],
    enabled: tab === "graph",
    queryFn: () => fetchMemoryGraph({ botId: bot, groupId: group }),
  });
  const episodesQ = useQuery({
    queryKey: ["memory-graph-episodes", bot, group, episodeFilter],
    enabled: tab === "episodes" && recordType === "episodes",
    queryFn: () =>
      fetchMemoryGraphEpisodes({ botId: bot, groupId: group, query: episodeFilter, limit: 50 }),
  });
  const entitiesQ = useQuery({
    queryKey: ["memory-graph-entities", bot, group, tab === "entities" ? entityFilter : ""],
    enabled: tab === "entities" || tab === "edges",
    queryFn: () =>
      fetchMemoryGraphEntities({ botId: bot, groupId: group, query: tab === "entities" ? entityFilter : "", limit: 80 }),
  });
  const edgesQ = useQuery({
    queryKey: ["memory-graph-edges", bot || null, group, includeInvalidEdges],
    enabled: tab === "edges",
    queryFn: () =>
      fetchMemoryGraphEdges({
        botId: bot,
        groupId: group,
        includeInvalid: includeInvalidEdges,
        limit: 100,
      }),
  });
  const scopesQ = useQuery({
    queryKey: ["memory-graph-scopes", bot || null],
    enabled: tab === "scopes",
    queryFn: () => fetchMemoryGraphScopes({ botId: bot }),
  });
  const categoriesQ = useQuery({
    queryKey: ["memory-graph-categories", bot || null, group],
    enabled: tab === "categories" || tab === "overview",
    queryFn: () => fetchMemoryGraphCategories({ botId: bot, groupId: group, limit: 200 }),
  });
  const hierQ = useQuery({
    queryKey: ["memory-graph-hier", bot || null, group],
    enabled: tab === "overview" || tab === "categories",
    queryFn: () => fetchMemoryGraphHierStatus({ botId: bot, groupId: group }),
  });
  const trashQ = useQuery({
    queryKey: ["memory-graph-trash", bot || null, group],
    enabled: tab === "trash",
    queryFn: () => fetchMemoryGraphTrash({ botId: bot, groupId: group, limit: 100 }),
  });
  const prefsQ = useQuery({
    queryKey: ["conversation-kernel-memory-preferences", bot || null, group],
    enabled: tab === "preferences",
    queryFn: () =>
      fetchConversationKernelMemoryPreferences({
        botId: bot,
        groupId: group,
      }),
  });
  const midQ = useQuery({
    queryKey: ["conversation-kernel-mid-term", bot || null, group],
    enabled: tab === "preferences",
    queryFn: () =>
      fetchConversationKernelMidTerm({
        botId: bot,
        groupId: group,
        limit: 30,
      }),
  });

  const invalidateGraph = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["memory-graph-stats"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-episodes"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-entities"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-edges"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-scopes"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-categories"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-trash"] }),
      qc.invalidateQueries({ queryKey: ["memory-graph-hier"] }),
      qc.invalidateQueries({ queryKey: ["conversation-kernel-memory"] }),
      qc.invalidateQueries({ queryKey: ["conversation-kernel-memory-preferences"] }),
      qc.invalidateQueries({ queryKey: ["conversation-kernel-mid-term"] }),
    ]);
  }, [qc]);

  const createEpisodeM = useMutation({
    mutationFn: postConversationKernelMemory,
    onSuccess: async () => {
      setDraft("");
      setComposeOpen(false);
      notifyOk("已写入记忆条目");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const deleteEpisodeM = useMutation({
    mutationFn: postConversationKernelMemoryDelete,
    onSuccess: async () => {
      notifyOk("已删除记忆条目");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const correctionM = useMutation({
    mutationFn: postConversationKernelMemoryCorrect,
    onSuccess: async (_data, input) => {
      setOpenRecord((record) => record?.editableEpisodeId === input.id
        ? { ...record, content: input.content, keywords: undefined, time: undefined }
        : record);
      setSearchHits(null);
      focusReadAction.current = true;
      setEpisodeDraft(null);
      notifyOk("记忆内容已更正");
      await invalidateGraph();
    },
    onError: (error) => setEpisodeEditError(axiosErrorDetail(error) || "更正失败，请重试。"),
  });
  const correctionContent = episodeDraft?.trim() ?? "";
  const canCorrect = !!openRecord?.editableEpisodeId && !!correctionContent
    && correctionContent !== openRecord.content.trim() && !correctionM.isPending;

  function beginCorrection(record: ReadableRecord) {
    if (!record.editableEpisodeId || correctionM.isPending) return;
    setEpisodeEditError("");
    setEpisodeDraft(record.content);
  }

  function cancelCorrection() {
    if (correctionM.isPending) return;
    focusReadAction.current = true;
    setEpisodeDraft(null);
    setEpisodeEditError("");
  }
  const clearM = useMutation({
    mutationFn: postConversationKernelMemoryClear,
    onSuccess: async (data) => {
      const result = data as { deleted?: number; available?: boolean };
      if (result.available === false) {
        notifyErr("记忆存储不可用，未删除条目。");
        return;
      }
      notifyOk(`已删除 ${num(result.deleted)} 条记忆`);
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const lifeM = useMutation({
    mutationFn: postConversationKernelMemoryLifecycle,
    onSuccess: async () => {
      notifyOk("记忆状态已更新");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const prefM = useMutation({
    mutationFn: postConversationKernelMemoryPreference,
    onSuccess: async () => {
      setPrefRule("");
      notifyOk("偏好已保存");
      await qc.invalidateQueries({ queryKey: ["conversation-kernel-memory-preferences"] });
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const entityM = useMutation({
    mutationFn: postMemoryGraphEntity,
    onSuccess: async () => {
      setEntityName("");
      notifyOk("实体已保存");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const entityDelM = useMutation({
    mutationFn: postMemoryGraphEntityDelete,
    onSuccess: async () => {
      notifyOk("实体已删除");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const edgeM = useMutation({
    mutationFn: postMemoryGraphEdge,
    onSuccess: async () => {
      setEdgeFact("");
      notifyOk("关系已保存");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const edgeDelM = useMutation({
    mutationFn: postMemoryGraphEdgeDelete,
    onSuccess: async () => {
      notifyOk("关系已删除（软删，可在「显示失效关系」中恢复）");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const edgeRestoreM = useMutation({
    mutationFn: postMemoryGraphEdgeRestore,
    onSuccess: async () => {
      notifyOk("关系已恢复");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const searchM = useMutation({
    mutationFn: postMemoryGraphSearch,
    onSuccess: (data, variables) => {
      setSearchHits({
        query: variables.query,
        episodes: data.episodes,
        entities: data.entities,
        edges: data.edges,
      });
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const extractM = useMutation({
    mutationFn: postMemoryGraphExtract,
    onSuccess: async (data) => {
      if (data.error) {
        notifyErr(data.error === "daily budget exhausted" ? "今日抽取额度已用完。" : "图谱抽取未完成，请检查模型和记忆存储状态。");
        return;
      }
      notifyOk(
        `抽取完成：实体 ${num(data.entities_upserted)} · 关系 ${num(data.edges_upserted)}${
          data.episodes != null ? ` · 处理 ${num(data.episodes)} 条记忆` : ""
        }`,
      );
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const hierRebuildM = useMutation({
    mutationFn: postMemoryGraphHierRebuild,
    onSuccess: async (data) => {
      if (data.ok === false || data.error) {
        notifyErr("图谱分类未能重建，请检查记忆存储状态。");
        return;
      }
      notifyOk(`分层重建完成：层 ${num(data.max_layer)} · 分类 ${num(data.categories)}`);
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const categoryM = useMutation({
    mutationFn: postMemoryGraphCategory,
    onSuccess: async () => {
      setCategoryName("");
      notifyOk("分类已保存");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const categoryDelM = useMutation({
    mutationFn: postMemoryGraphCategoryDelete,
    onSuccess: async () => {
      notifyOk("分类已删除（可在回收站恢复）");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const trashRestoreM = useMutation({
    mutationFn: postMemoryGraphTrashRestore,
    onSuccess: async () => {
      notifyOk("已从回收站恢复");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const trashPurgeM = useMutation({
    mutationFn: postMemoryGraphTrashPurge,
    onSuccess: async () => {
      notifyOk("已彻底删除");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const importM = useMutation({
    mutationFn: postMemoryGraphImport,
    onSuccess: async (data) => {
      if (data.ok === false || data.error) {
        notifyErr("没有导入图谱，请检查记忆存储状态。");
        return;
      }
      notifyOk(
        `导入完成：实体 ${num(data.entities_upserted)} · 关系 ${num(data.edges_upserted)} · 分类 ${num(data.categories_upserted)}`,
      );
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const clearGraphM = useMutation({
    mutationFn: postMemoryGraphClear,
    onSuccess: async (data) => {
      notifyOk(
        `已移至回收站：实体 ${num(data.entities)} · 关系 ${num(data.edges)} · 分类 ${num(data.categories)}`,
      );
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const exportM = useMutation({
    mutationFn: fetchMemoryGraphExport,
    onSuccess: (data) => {
      const text = JSON.stringify(data, null, 2);
      setExportJson(text);
      notifyOk("导出完成");
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });

  async function purgeTrash(kind: "entity" | "category", id: string | number, name: string) {
    if (
      !(await confirm({
        title: kind === "entity" ? "彻底删除实体" : "彻底删除分类",
        subtitle: `彻底删除${kind === "entity" ? "实体" : "分类"}「${name}」？`,
        warnings: ["此操作不可恢复。"],
        confirmLabel: "彻底删除",
      }))
    )
      return;
    trashPurgeM.mutate({ kind, id, botId: bot });
  }

  const prefs = prefsQ.data?.items ?? [];
  const midItems = midQ.data?.items ?? [];
  const entities = entitiesQ.data?.items ?? [];
  const edges = edgesQ.data?.items ?? [];
  const episodes = episodesQ.data?.items ?? [];
  const categories = categoriesQ.data?.items ?? [];
  const categoriesByLayer = groupCategoriesByLayer(categories);
  const trash = trashQ.data;
  const matchingSearch = searchHits?.query === episodeQuery.trim() ? searchHits : null;
  const searchResultCount = matchingSearch ? (
    (recordType === "all" ? matchingSearch.episodes.length : 0)
    + (recordType === "all" || recordType === "entities" ? matchingSearch.entities.length : 0)
    + (recordType === "all" || recordType === "edges" ? matchingSearch.edges.length : 0)
  ) : 0;
  const graphNodes = graphQ.data?.nodes;
  const graphEdges = graphQ.data?.edges;
  const graphLinksOnScreen = useMemo(() => {
    const ids = new Set(graphNodes?.map((node) => node.id));
    return graphEdges?.filter((link) => ids.has(link.source) && ids.has(link.target)) ?? [];
  }, [graphNodes, graphEdges]);
  const scopeName = group == null ? "全部群聊及全局记忆" : `群 ${group}`;
  const graphScopeName = group == null ? "全局图谱（不含各群图谱）" : `群 ${group}`;

  async function rebuildCategories() {
    if (await confirm({
      title: "重建分类层级",
      subtitle: `范围：${graphScopeName}。`,
      warnings: ["旧分类会被移入回收站，重建过程可能调用模型。"],
      confirmLabel: "确认重建",
    })) hierRebuildM.mutate({ botId: bot, groupId: group });
  }

  function readRecord(record: ReadableRecord, trigger: HTMLButtonElement) {
    recordTrigger.current = trigger;
    setOpenRecord(record);
  }

  return (
    <div className="min-w-0 space-y-3">
      <nav className="seg-tabs--routes grid grid-cols-2 gap-1 p-1 sm:flex sm:flex-wrap" aria-label="记忆工作区">
        {MEMORY_SECTIONS.map(({ label, icon: Icon, tabs }) => {
          const selected = label === section.label;
          return (
            <Button
              key={label}
              id={`memory-section-${tabs[0].id}`}
              type="button"
              variant="ghost"
              className="h-9 min-w-0 justify-center gap-1.5 px-1 sm:justify-start sm:gap-2 sm:px-3"
              aria-pressed={selected}
              onClick={() => { if (!selected) setTab(tabs[0].id); }}
            >
              <Icon className="hidden size-4 shrink-0 sm:block" aria-hidden />
              {label}
            </Button>
          );
        })}
      </nav>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)} className="min-w-0 space-y-3">
        {section.tabs.length > 1 ? (
          <TabsList aria-label={section.label} className="seg-tabs--accent seg-tabs--inset flex h-auto w-full flex-wrap justify-start gap-0.5 sm:w-fit">
            {section.tabs.map(({ id, label }) => (
              <TabsTrigger key={id} value={id} className="px-2 sm:px-3">{label}</TabsTrigger>
            ))}
          </TabsList>
        ) : null}

        <TabsContent value="overview" className="space-y-3">
          <StateBlock loading={statsQ.isLoading} error={statsQ.error}>
            <div className="console-panel-grid grid-cols-2 lg:grid-cols-5">
              <IconStatCard
                title="记忆条目"
                value={num(statsQ.data?.episode_count)}
                icon={MessageSquare}
                subtitle="最多统计最近 200 条"
              />
              <IconStatCard
                title="实体"
                value={num(statsQ.data?.entity_count)}
                icon={Brain}
                subtitle={`其中人物 ${num(statsQ.data?.speaker_entity_count)}`}
              />
              <IconStatCard
                title="关系"
                value={num(statsQ.data?.active_edge_count)}
                icon={GitBranch}
                subtitle="仅有效关系"
              />
              <IconStatCard
                title="分类"
                value={num(statsQ.data?.category_count)}
                icon={Layers}
                subtitle="图谱分层类目"
              />
              <IconStatCard
                title="记忆范围"
                value={statsQ.data?.scope_keys?.length ?? "—"}
                icon={Globe}
                subtitle={statsQ.data?.scope_key || "—"}
              />
            </div>
          </StateBlock>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-base">分层分类</CardTitle>
                <CardDescription>从当前范围的记忆中提取人物、概念和关系，再按层组织分类。</CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={Sparkles}
                  iconMotion="scale"
                  disabled={extractM.isPending}
                  onClick={async () => {
                    if (await confirm({
                      title: "从记忆抽取图谱",
                      subtitle: `从${scopeName}选择最近最多 20 条记忆，抽取结果写回条目所在范围。`,
                      warnings: ["抽取会把所选记忆文本发给配置的模型，可能消耗额度。"],
                      confirmLabel: "开始抽取",
                    })) extractM.mutate({ botId: bot, groupId: group, limit: 20 });
                  }}
                >
                  抽取最近 20 条
                </Button>
                <Button
                  size="sm"
                  icon={Layers}
                  disabled={hierRebuildM.isPending}
                  onClick={() => void rebuildCategories()}
                >
                  重建分层
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <StateBlock loading={hierQ.isLoading} error={hierQ.error}>
                <div className="grid gap-2 text-sm sm:grid-cols-3">
                  <div className="rounded-pallas-md border px-3 py-2">
                    <div className="text-xs text-muted-foreground">当前层数</div>
                    <div className="font-medium">{num(hierQ.data?.max_layer)}</div>
                  </div>
                  <div className="rounded-pallas-md border px-3 py-2">
                    <div className="text-xs text-muted-foreground">上次重建</div>
                    <div className="font-medium">{formatTs(hierQ.data?.last_rebuild_at)}</div>
                  </div>
                  <div className="rounded-pallas-md border px-3 py-2 sm:col-span-1">
                    <div className="text-xs text-muted-foreground">范围摘要</div>
                    <div className="font-medium">
                      {hierQ.data?.group_summary?.trim() || "—"}
                    </div>
                  </div>
                </div>
                {hierQ.data?.entity_count_at_rebuild != null ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    重建时实体数 {num(hierQ.data.entity_count_at_rebuild)} · 当前分类{" "}
                    {num(categoriesQ.data?.total ?? statsQ.data?.category_count)}
                  </p>
                ) : null}
              </StateBlock>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">清空记忆条目</CardTitle>
              <CardDescription>
                {group == null ? "删除当前机器人的全部记忆条目，包括每个群和全局。此操作不会清空图谱。" : `仅删除群 ${group} 的记忆条目，不会清空图谱。`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                icon={Trash2}
                disabled={clearM.isPending}
                onClick={async () => {
                  if (await confirm({
                    title: "清空记忆条目",
                    subtitle: group == null ? "清空当前机器人的全部记忆条目，包括所有群聊和全局记忆？" : `清空群 ${group} 的记忆条目？`,
                    warnings: ["此操作不可恢复。"],
                    confirmLabel: "确认清空",
                  })) clearM.mutate({ botId: bot, groupId: group });
                }}
              >
                清空记忆条目
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="graph">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">图谱视图</CardTitle>
              <CardDescription>
                {graphQ.data
                  ? `${graphScopeName} · ${graphQ.data.nodes.length} 个节点 · ${graphLinksOnScreen.length} 条连线`
                  : scopeName}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={graphQ.isLoading} error={graphQ.error}>
                <MemoryForceGraph
                  nodes={graphQ.data?.nodes ?? []}
                  edges={graphLinksOnScreen}
                />
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="episodes" role="region" aria-labelledby="memory-section-episodes" tabIndex={-1} className="ai-memory-workbench">
          <Card className="min-w-0 overflow-hidden shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 border-b p-4 sm:p-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-base">记忆条目</CardTitle>
                  {group == null ? <span className="text-xs text-muted-foreground">全部范围</span> : null}
                </div>
                <CardDescription className="mt-1">
                  查关键词，或切换类型查实体和关系。
                </CardDescription>
              </div>
              <Button
                type="button"
                size="sm"
                icon={Plus}
                aria-expanded={composeOpen}
                aria-controls="memory-episode-compose"
                onClick={() => setComposeOpen(!composeOpen)}
              >
                {composeOpen ? "收起" : "写入记忆"}
              </Button>
            </CardHeader>
            <div id="memory-episode-compose" hidden={!composeOpen} className="space-y-2 border-b p-4 sm:p-5">
              <Label htmlFor="memory-episode-draft">记忆内容</Label>
              <p className="text-xs text-muted-foreground">写入范围：{scopeName}</p>
              <Textarea
                id="memory-episode-draft"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="记录一条长期记忆…"
                rows={3}
              />
              <Button
                type="button"
                size="sm"
                icon={Save}
                disabled={!draft.trim() || createEpisodeM.isPending}
                onClick={() => createEpisodeM.mutate({ botId: bot, groupId: group, content: draft.trim() })}
              >
                保存
              </Button>
            </div>
            <form
              className="flex flex-wrap items-center gap-2 border-b px-4 py-3 sm:px-5"
              aria-label="记忆查询"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                if (recordType !== "episodes" && episodeQuery.trim() && !searchM.isPending) {
                  searchM.mutate({ botId: bot, groupId: group, query: episodeQuery.trim() });
                }
              }}
            >
              <MemorySearchField
                label={recordType === "episodes" ? "筛选记忆条目" : "跨类型搜索关键词"}
                query={episodeQuery}
                onChange={(query) => {
                  setEpisodeQuery(query);
                  if (searchM.isError) searchM.reset();
                }}
              />
              <MemoryRecordSelect value={recordType} onChange={setRecordType} />
              {recordType !== "episodes" ? (
                <Button type="submit" size="sm" icon={Search} disabled={!episodeQuery.trim() || searchM.isPending}>
                  查询
                </Button>
              ) : null}
            </form>
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-b bg-pallas-muted/20 px-4 py-2 text-xs text-muted-foreground sm:px-5">
              <span className="font-medium text-foreground">查询结果</span>
              <span role="status">
                {recordType === "episodes"
                  ? episodesQ.isFetching ? "正在读取…" : episodesQ.isError ? "暂时无法读取" : `显示 ${episodes.length} 条 · 单次最多 50 条`
                  : searchM.isPending ? "正在搜索…" : matchingSearch ? "显示 " + searchResultCount + " 条" : "输入关键词后查询"}
              </span>
            </div>
            <CardContent className="p-0">
              {recordType !== "episodes" ? (
                <StateBlock loading={searchM.isPending} error={searchM.error}>
                  {matchingSearch ? (
                    <div className="space-y-3 p-4 text-sm sm:p-5">
                      <p className="break-words text-xs text-muted-foreground">
                        “{matchingSearch.query}”的搜索结果
                      </p>
                      {recordType === "all" ? <div className="space-y-1.5">
                        <div className="mb-1 text-xs text-muted-foreground">记忆条目 · {matchingSearch.episodes.length}</div>
                        {matchingSearch.episodes.length ? (
                          matchingSearch.episodes.map((e) => (
                            <MemorySearchHit key={e.id} record={{ kind: "记忆条目", id: e.id, content: e.content, source: e.source, sourceGroup: e.group_id }} onRead={readRecord} />
                          ))
                        ) : (
                          <p className="p-3 text-muted-foreground">暂无匹配结果。</p>
                        )}
                      </div> : null}
                      {recordType === "all" || recordType === "entities" ? <div className="space-y-1.5">
                        <div className="mb-1 text-xs text-muted-foreground">实体 · {matchingSearch.entities.length}</div>
                        {matchingSearch.entities.length ? (
                          matchingSearch.entities.map((e) => (
                            <MemorySearchHit key={e.id} record={{ kind: "实体", id: e.id, title: e.name, content: e.summary || "" }} onRead={readRecord} />
                          ))
                        ) : (
                          <p className="p-3 text-muted-foreground">暂无匹配结果。</p>
                        )}
                      </div> : null}
                      {recordType === "all" || recordType === "edges" ? <div className="space-y-1.5">
                        <div className="mb-1 text-xs text-muted-foreground">关系 · {matchingSearch.edges.length}</div>
                        {matchingSearch.edges.length ? (
                          matchingSearch.edges.map((e) => (
                            <MemorySearchHit key={e.id} record={{ kind: "关系", id: e.id, content: e.fact }} onRead={readRecord} />
                          ))
                        ) : (
                          <p className="p-3 text-muted-foreground">暂无匹配结果。</p>
                        )}
                      </div> : null}
                    </div>
                  ) : (
                    <p className="p-6 text-center text-sm text-muted-foreground">输入关键词后，按记录类型查询当前作用域。</p>
                  )}
                </StateBlock>
              ) : (
                <StateBlock loading={episodesQ.isLoading} error={episodesQ.error}>
                  {episodes.length ? (
                    <ul aria-label="记忆条目" className="divide-y divide-border">
                      {episodes.map((item) => (
                        <li key={item.id} className="flex items-start gap-2 px-4 py-3 sm:gap-3 sm:px-5">
                          <span className="hidden rounded-pallas-md bg-muted p-2 text-muted-foreground sm:inline-flex">
                            <MessageSquare className="size-4" aria-hidden />
                          </span>
                          <button type="button" className="ai-memory-workbench__record console-route-link min-w-0 flex-1 space-y-1 p-1 text-left"
                            aria-label={`查看记忆条目 ${item.id}`}
                            onClick={({ currentTarget }) => readRecord(episodeRecord(item), currentTarget)}>
                            <span className="ai-growth-primary-text line-clamp-2 break-words text-sm font-medium leading-relaxed">{item.content}</span>
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                              <span className="break-words">{item.source || "记忆"}</span>
                              {item.group_id && item.group_id !== group ? <span>群 {item.group_id}</span> : null}
                              <span title={formatTs(item.updated_at ?? item.created_at)}>{relativeTimeAgo(item.updated_at ?? item.created_at)}</span>
                            </span>
                          </button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="icon" variant="ghost"
                                ref={(node) => {
                                  if (node) rowMenuTriggers.current.set(item.id, node);
                                  else rowMenuTriggers.current.delete(item.id);
                                }}
                                aria-label={`条目 ${item.id} 的操作`}>
                                <Ellipsis className="size-4" aria-hidden />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                className="gap-2"
                                disabled={!episodeRecord(item).editableEpisodeId || correctionM.isPending}
                                onSelect={() => {
                                  const record = episodeRecord(item);
                                  recordTrigger.current = rowMenuTriggers.current.get(item.id) ?? null;
                                  setOpenRecord(record);
                                  beginCorrection(record);
                                }}
                              >
                                <Pencil className="size-4" aria-hidden /> 编辑
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="gap-2"
                                disabled={!item.content?.trim() || extractM.isPending}
                                onSelect={async () => {
                                  if (await confirm({
                                    title: "从这条记忆抽取图谱",
                                    subtitle: `抽取结果写入 ${graphScopeName}。`,
                                    warnings: ["记忆文本会发送给配置的模型，可能消耗额度。"],
                                    confirmLabel: "开始抽取",
                                  })) extractM.mutate({ botId: bot, groupId: group, text: item.content, episodeId: item.id });
                                }}
                              >
                                <Sparkles className="size-4" aria-hidden /> 抽取图谱
                              </DropdownMenuItem>
                              <DropdownMenuItem className="gap-2" disabled={lifeM.isPending} onSelect={() => lifeM.mutate({ id: Number(item.id), action: "reinforce" })}>
                                <TrendingUp className="size-4" aria-hidden /> 强化
                              </DropdownMenuItem>
                              <DropdownMenuItem className="gap-2" disabled={lifeM.isPending} onSelect={() => lifeM.mutate({ id: Number(item.id), action: "weaken" })}>
                                <TrendingDown className="size-4" aria-hidden /> 削弱
                              </DropdownMenuItem>
                              <DropdownMenuItem className="gap-2" disabled={lifeM.isPending} onSelect={() => lifeM.mutate({ id: Number(item.id), action: "freeze" })}>
                                <Snowflake className="size-4" aria-hidden /> 冻结
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="gap-2 text-destructive focus:text-destructive"
                                disabled={deleteEpisodeM.isPending}
                                onSelect={async () => {
                                  if (await confirm({
                                    title: "删除记忆条目",
                                    subtitle: "删除这条记忆？",
                                    confirmLabel: "删除记忆",
                                  })) deleteEpisodeM.mutate({ id: Number(item.id), botId: bot });
                                }}
                              >
                                <Trash2 className="size-4" aria-hidden /> 删除
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="p-6 text-center text-sm text-muted-foreground">
                      {episodeFilter ? "没有匹配的记忆条目。" : "当前范围还没有记忆条目。"}
                    </p>
                  )}
                </StateBlock>
              )}
            </CardContent>
          </Card>
          <aside aria-label="记忆范围概况">
            <MemoryScopeSummary scopeName={scopeName} stats={statsQ.data} error={statsQ.isError} />
          </aside>
        </TabsContent>

        <TabsContent value="entities" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">新建实体</CardTitle>
              <CardDescription>新增图谱节点，例如人物、地点或概念。</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input
                className="min-w-[10rem] flex-1"
                aria-label="实体名称"
                placeholder="实体名称"
                value={entityName}
                onChange={(e) => setEntityName(e.target.value)}
              />
              <Button
                size="sm"
                icon={Plus}
                disabled={!entityName.trim() || entityM.isPending}
                onClick={() =>
                  entityM.mutate({
                    botId: bot,
                    groupId: group,
                    name: entityName.trim(),
                  })
                }
              >
                添加
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">实体</CardTitle>
              <CardDescription>在当前记忆范围内按名称或摘要筛选。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <MemorySearchField label="筛选实体" query={entityQuery} onChange={setEntityQuery} />
              <StateBlock loading={entitiesQ.isLoading} error={entitiesQ.error}>
                <div className="divide-y rounded-pallas-md border empty:hidden">
                  {entities.map((ent) => (
                    <div key={ent.id} className="flex min-w-0 flex-wrap items-start justify-between gap-2 px-3 py-2 text-sm">
                      <div className="min-w-0 flex-1 break-words">
                        <div className="font-medium">{ent.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {memoryNodeKindLabel(ent.kind)}
                          {ent.is_speaker ? " · 发言者" : ""} · ID {ent.id}
                        </div>
                        {ent.summary ? (
                          <div className="mt-1 text-xs text-muted-foreground">
                            <TruncatedText text={ent.summary} lines={2} />
                          </div>
                        ) : null}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive"
                        icon={Trash2}
                        disabled={entityDelM.isPending}
                        onClick={async () => {
                          if (await confirm({
                            title: "删除实体",
                            subtitle: `将「${ent.name}」移至回收站？`,
                            warnings: ["关联的关系可能失效。"],
                            confirmLabel: "删除实体",
                          })) entityDelM.mutate({ id: ent.id, botId: bot });
                        }}
                      >
                        删除
                      </Button>
                    </div>
                  ))}
                </div>
                {!entities.length ? (
                  <p className="text-sm text-muted-foreground">暂无实体</p>
                ) : null}
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="edges" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">新建关系</CardTitle>
              <CardDescription>填写两个实体的 ID，并说明它们之间的关系。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Input
                  aria-label="起点实体 ID"
                placeholder="起点实体 ID"
                  value={edgeSource}
                  onChange={(e) => setEdgeSource(e.target.value)}
                />
                <Input
                  aria-label="终点实体 ID"
                placeholder="终点实体 ID"
                  value={edgeTarget}
                  onChange={(e) => setEdgeTarget(e.target.value)}
                />
              </div>
              <Input
                aria-label="关系说明"
                placeholder="关系说明"
                value={edgeFact}
                onChange={(e) => setEdgeFact(e.target.value)}
              />
              <Button
                size="sm"
                icon={GitBranchPlus}
                disabled={
                  !edgeFact.trim() ||
                  !edgeSource.trim() ||
                  !edgeTarget.trim() ||
                  edgeM.isPending
                }
                onClick={() =>
                  edgeM.mutate({
                    botId: bot,
                    groupId: group,
                    fact: edgeFact.trim(),
                    sourceEntityId: edgeSource.trim(),
                    targetEntityId: edgeTarget.trim(),
                  })
                }
              >
                添加关系
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-base">关系</CardTitle>
                <CardDescription>查看实体之间已有的连接。</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="include-invalid-edges"
                  checked={includeInvalidEdges}
                  onCheckedChange={setIncludeInvalidEdges}
                />
                <Label htmlFor="include-invalid-edges" className="text-xs font-normal">
                  显示失效关系
                </Label>
              </div>
            </CardHeader>
            <CardContent>
              <StateBlock loading={edgesQ.isLoading} error={edgesQ.error}>
                <div className="divide-y rounded-pallas-md border empty:hidden">
                  {edges.map((edge) => {
                    const src = entities.find((e) => e.id === edge.source_entity_id)?.name;
                    const tgt = entities.find((e) => e.id === edge.target_entity_id)?.name;
                    const invalid = edge.invalid_at != null;
                    return (
                      <div
                        key={edge.id}
                        className="flex min-w-0 flex-wrap items-start justify-between gap-2 px-3 py-2 text-sm"
                      >
                        <div className="min-w-0 flex-1 break-words">
                          <div className="text-xs text-muted-foreground">
                            {src || edge.source_entity_id} → {tgt || edge.target_entity_id}
                            {invalid ? " · 已失效" : ""}
                          </div>
                          <TruncatedText text={edge.fact} lines={2} />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {invalid ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              icon={Undo2}
                              iconMotion="undo"
                              disabled={edgeRestoreM.isPending}
                              onClick={() => edgeRestoreM.mutate({ id: edge.id, botId: bot })}
                            >
                              恢复
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              icon={Trash2}
                              disabled={edgeDelM.isPending}
                              onClick={() => edgeDelM.mutate({ id: edge.id, botId: bot })}
                            >
                              标为失效
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {!edges.length ? (
                    <p className="px-3 py-2 text-sm text-muted-foreground">暂无关系记录。</p>
                  ) : null}
                </div>
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories" className="space-y-3">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle className="text-base">新建分类</CardTitle>
                <CardDescription>添加分类，层级范围为 1 到 16。</CardDescription>
              </div>
              <Button
                size="sm"
                variant="outline"
                icon={Layers}
                disabled={hierRebuildM.isPending}
                onClick={() => void rebuildCategories()}
              >
                重建分层
              </Button>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Input
                className="min-w-[10rem] flex-1"
                aria-label="分类名称"
                placeholder="分类名称"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
              />
              <Input
                className="w-20"
                type="number"
                min={1}
                max={16}
                aria-label="分类层级"
                placeholder="层级"
                value={categoryLayer}
                onChange={(e) => setCategoryLayer(e.target.value)}
              />
              <Button
                size="sm"
                icon={Plus}
                disabled={!categoryName.trim() || categoryM.isPending}
                onClick={() =>
                  categoryM.mutate({
                    botId: bot,
                    groupId: group,
                    name: categoryName.trim(),
                    layer: Math.max(1, Math.min(16, num(categoryLayer, 1))),
                  })
                }
              >
                添加
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">分类</CardTitle>
              <CardDescription>按层查看分类、上级分类和成员数量。</CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={categoriesQ.isLoading} error={categoriesQ.error}>
                <div className="space-y-4">
                  {categoriesByLayer.map(({ layer, items }) => (
                    <div key={layer}>
                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                        第 {layer} 层 · {items.length} 个
                      </div>
                      <div className="divide-y rounded-pallas-md border">
                        {items.map((cat) => (
                          <div key={cat.id} className="flex min-w-0 flex-wrap items-start justify-between gap-2 px-3 py-2 text-sm">
                            <div className="min-w-0 flex-1 break-words">
                              <div className="font-medium">{cat.name}</div>
                              <div className="text-xs text-muted-foreground">
                                ID {cat.id}
                                {cat.parent_id != null ? ` · 上级 ID ${cat.parent_id}` : ""}
                                {cat.member_entity_ids?.length
                                  ? ` · 成员 ${cat.member_entity_ids.length}`
                                  : ""}
                                {cat.source ? ` · ${cat.source}` : ""}
                              </div>
                              {cat.summary ? (
                                <div className="mt-1 text-xs text-muted-foreground">
                                  <TruncatedText text={cat.summary} lines={2} />
                                </div>
                              ) : null}
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive"
                              icon={Trash2}
                              disabled={categoryDelM.isPending}
                              onClick={async () => {
                                if (await confirm({
                                  title: "删除分类",
                                  subtitle: `将「${cat.name}」移至回收站？`,
                                  confirmLabel: "删除分类",
                                })) categoryDelM.mutate({ id: cat.id, botId: bot });
                              }}
                            >
                              删除
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!categories.length ? (
                    <p className="text-sm text-muted-foreground">暂无分类信息。</p>
                  ) : null}
                </div>
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trash" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">回收站</CardTitle>
              <CardDescription>这里仅收录已删除的图谱实体、分类和已失效关系。实体与分类可彻底删除，关系可恢复。</CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={trashQ.isLoading} error={trashQ.error}>
                <div className="space-y-4 text-sm">
                  <div>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      实体 · {(trash?.entities ?? []).length}
                    </div>
                    <div className="max-h-64 divide-y overflow-auto rounded-pallas-md border">
                      {(trash?.entities ?? []).map((ent) => (
                        <div
                          key={ent.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-medium">{ent.name}</div>
                            <div className="text-xs text-muted-foreground">ID {ent.id}</div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              icon={Undo2}
                              iconMotion="undo"
                              disabled={trashRestoreM.isPending}
                              onClick={() =>
                                trashRestoreM.mutate({ kind: "entity", id: ent.id, botId: bot })
                              }
                            >
                              恢复
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2 text-xs"
                              icon={Trash2}
                              disabled={trashPurgeM.isPending}
                              onClick={() => void purgeTrash("entity", ent.id, ent.name)}
                            >
                              彻底删除
                            </Button>
                          </div>
                        </div>
                      ))}
                      {!(trash?.entities ?? []).length ? (
                        <p className="p-3 text-muted-foreground">暂无已删除实体。</p>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      关系 · {(trash?.edges ?? []).length}
                    </div>
                    <div className="max-h-64 divide-y overflow-auto rounded-pallas-md border">
                      {(trash?.edges ?? []).map((edge) => (
                        <div
                          key={edge.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <TruncatedText text={edge.fact} lines={2} />
                            <div className="text-xs text-muted-foreground">ID {edge.id}</div>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            icon={Undo2}
                            iconMotion="undo"
                            disabled={trashRestoreM.isPending}
                            onClick={() =>
                              trashRestoreM.mutate({ kind: "edge", id: edge.id, botId: bot })
                            }
                          >
                            恢复
                          </Button>
                        </div>
                      ))}
                      {!(trash?.edges ?? []).length ? (
                        <p className="p-3 text-muted-foreground">暂无失效关系。</p>
                      ) : null}
                    </div>
                  </div>
                  <div>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      分类 · {(trash?.categories ?? []).length}
                    </div>
                    <div className="max-h-64 divide-y overflow-auto rounded-pallas-md border">
                      {(trash?.categories ?? []).map((cat) => (
                        <div
                          key={cat.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="font-medium">{cat.name}</div>
                            <div className="text-xs text-muted-foreground">
                              第 {num(cat.layer, 1)} 层 · ID {cat.id}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              icon={Undo2}
                              iconMotion="undo"
                              disabled={trashRestoreM.isPending}
                              onClick={() =>
                                trashRestoreM.mutate({
                                  kind: "category",
                                  id: cat.id,
                                  botId: bot,
                                })
                              }
                            >
                              恢复
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2 text-xs"
                              icon={Trash2}
                              disabled={trashPurgeM.isPending}
                              onClick={() => void purgeTrash("category", cat.id, cat.name)}
                            >
                              彻底删除
                            </Button>
                          </div>
                        </div>
                      ))}
                      {!(trash?.categories ?? []).length ? (
                        <p className="p-3 text-muted-foreground">暂无已删除分类。</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="import" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">导入 JSON</CardTitle>
              <CardDescription>把实体、关系和分类写入顶部选择的记忆范围；不导入记忆条目。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                aria-label="要导入的图谱 JSON"
                value={importJson}
                onChange={(e) => setImportJson(e.target.value)}
                placeholder='{"entities":[],"edges":[],"categories":[]}'
                rows={8}
                className="font-mono text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  icon={Upload}
                  iconMotion="up"
                  disabled={!importJson.trim() || importM.isPending}
                  onClick={async () => {
                    try {
                      const payload = JSON.parse(importJson) as Record<string, unknown>;
                      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
                        notifyErr("JSON 必须是一个对象。");
                        return;
                      }
                      if (!(await confirm({
                        title: "导入图谱数据",
                        subtitle: `写入 ${graphScopeName}。同名实体等已有记录可能更新，不会导入记忆条目。`,
                        confirmLabel: "确认导入",
                      }))) return;
                      importM.mutate({ botId: bot, groupId: group, payload });
                    } catch {
                      notifyErr("JSON 格式不正确，请检查后重试。");
                    }
                  }}
                >
                  导入
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  icon={Trash2}
                  disabled={clearGraphM.isPending}
                  onClick={async () => {
                    if (await confirm({
                      title: "清空当前图谱",
                      subtitle: `范围：${graphScopeName}。实体、关系和分类将移入回收站，不会删除记忆条目。`,
                      confirmLabel: "移至回收站",
                    })) clearGraphM.mutate({ botId: bot, groupId: group, hard: false });
                  }}
                >
                  清空当前图谱
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">导出</CardTitle>
              <CardDescription>{group == null ? "导出时将包含机器人全部范围内的最近记忆条目，但图谱数据只取全局图谱。" : "导出当前群的记忆和图谱数据。"} 最多 200 条记忆、200 个实体、500 条有效关系和 500 个分类，不是完整备份。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={Download}
                  iconMotion="down"
                  disabled={exportM.isPending}
                  onClick={() => exportM.mutate({ botId: bot, groupId: group })}
                >
                  生成导出数据
                </Button>
                <CopyIconButton
                  label="复制导出 JSON"
                  disabled={!exportJson}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(exportJson);
                      notifyOk("已复制到剪贴板");
                      return true;
                    } catch {
                      notifyErr("复制失败");
                      return false;
                    }
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  icon={Download}
                  iconMotion="down"
                  disabled={!exportJson}
                  onClick={() => {
                    const blob = new Blob([exportJson], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `memory-graph-${bot}-${group ?? 0}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    notifyOk("已开始下载");
                  }}
                >
                  下载
                </Button>
              </div>
              {exportJson ? (
                <Textarea
                  aria-label="生成的图谱 JSON"
                  value={exportJson}
                  readOnly
                  rows={8}
                  className="font-mono text-xs"
                />
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="scopes">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">记忆范围</CardTitle>
              <CardDescription>列出当前机器人已有记录的全局或群聊范围。</CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={scopesQ.isLoading} error={scopesQ.error}>
                <div className="space-y-2">
                  {(scopesQ.data?.items ?? []).map((s) => (
                    <div
                      key={s.scope_key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-pallas-md border px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <div className="break-words font-medium">{s.group_id ? `群 ${s.group_id}` : "全局记忆"}</div>
                        <div className="break-all font-mono text-xs text-muted-foreground">{s.scope_key}</div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          条目 {s.episode_count} · 实体 {s.entity_count} · 关系 {s.edge_count}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="h-7 px-2 text-xs"
                        icon={Trash2}
                        disabled={clearGraphM.isPending}
                        onClick={async () => {
                          if (await confirm({
                            title: "清空指定范围图谱",
                            subtitle: `范围：${s.scope_key}。实体、关系和分类将移入回收站，不会删除记忆条目。`,
                            confirmLabel: "移至回收站",
                          })) clearGraphM.mutate({ botId: s.bot_id, groupId: s.group_id, hard: false });
                        }}
                      >
                        清空图谱
                      </Button>
                    </div>
                  ))}
                  {!(scopesQ.data?.items ?? []).length ? (
                    <p className="text-sm text-muted-foreground">还没有记忆范围记录。</p>
                  ) : null}
                </div>
              </StateBlock>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences" role="region" aria-labelledby="memory-section-preferences" tabIndex={-1} className="space-y-3">
          <div className="console-panel-grid lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">偏好规则</CardTitle>
                <CardDescription>为当前范围添加「不要做什么」的偏好规则。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  value={prefRule}
                  onChange={(e) => setPrefRule(e.target.value)}
                  aria-label="不要做什么"
                  placeholder="例如：反复提考试"
                />
                <Button
                  size="sm"
                  icon={Plus}
                  disabled={!prefRule.trim() || prefM.isPending}
                  onClick={() =>
                    prefM.mutate({
                      botId: bot,
                      groupId: group,
                      rule: prefRule.trim(),
                      polarity: "dont",
                    })
                  }
                >
                  添加偏好
                </Button>
                <StateBlock loading={prefsQ.isLoading} error={prefsQ.error} empty={!prefs.length} emptyText="还没有偏好规则。">
                <div className="divide-y rounded-pallas-md border text-sm">
                  {prefs.map((item) => (
                    <div key={String(item.id)} className="break-words px-3 py-2">
                      <span className="text-xs text-muted-foreground">{item.polarity === "dont" ? "避免" : item.polarity === "do" ? "偏好" : "规则"}</span>{" "}
                      {String(item.rule || "")}
                    </div>
                  ))}
                </div>
                </StateBlock>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">会话摘要</CardTitle>
                <CardDescription>会话变长后生成的简要回顾。</CardDescription>
              </CardHeader>
              <CardContent>
                <StateBlock loading={midQ.isLoading} error={midQ.error}>
                  <div className="max-h-48 space-y-2 overflow-auto text-sm">
                    {midItems.map((item, idx) => (
                      <div
                        key={`${item.user_id}-${item.created_at}-${idx}`}
                        className="rounded-pallas-md border px-2 py-1.5"
                      >
                        <p className="text-xs text-muted-foreground">
                          用户 {String(item.user_id)} · 群 {String(item.group_id)}
                        </p>
                        <p>{String(item.summary || "")}</p>
                      </div>
                    ))}
                    {!midItems.length ? (
                      <p className="text-sm text-muted-foreground">暂无会话摘要。</p>
                    ) : null}
                  </div>
                </StateBlock>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
      <Dialog open={openRecord != null} onOpenChange={(open) => {
        if (!open && !correctionM.isPending) {
          if (isEditingEpisode) cancelCorrection();
          else setOpenRecord(null);
        }
      }}>
        {openRecord ? (
          <DialogContent
            className="ai-memory-workbench__reader ai-growth-dialog"
            onPointerDownOutside={(event) => { if (isEditingEpisode) event.preventDefault(); }}
            onCloseAutoFocus={(event) => {
              if (recordTrigger.current?.isConnected) {
                event.preventDefault();
                recordTrigger.current.focus();
              }
            }}>
            <DialogHeader className="ai-memory-workbench__dialog-header">
              <DialogTitle>{isEditingEpisode ? "编辑记忆条目" : openRecord.title || openRecord.kind}</DialogTitle>
              <DialogDescription className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs">
                <span>#{openRecord.id} · {scopeName}</span>
                {openRecord.sourceGroup && openRecord.sourceGroup !== group ? <span>来源群 {openRecord.sourceGroup}</span> : null}
                {openRecord.source ? <span className="break-all">{openRecord.source}</span> : null}
                {openRecord.time && openRecord.time !== "—" ? <span title="记录时间">{openRecord.time}</span> : null}
              </DialogDescription>
            </DialogHeader>
            {isEditingEpisode ? (
              <>
                <form id="memory-correction-form" className="ai-memory-workbench__dialog-body min-h-0 space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  if (!canCorrect || !openRecord.editableEpisodeId) return;
                  setEpisodeEditError("");
                  correctionM.mutate({ id: openRecord.editableEpisodeId, botId: bot, content: correctionContent });
                }}>
                  <Label htmlFor="memory-correction-content">记忆内容</Label>
                  <Textarea
                    id="memory-correction-content"
                    ref={editorInput}
                    value={episodeDraft}
                    onChange={(event) => { setEpisodeDraft(event.target.value); setEpisodeEditError(""); }}
                    rows={4}
                    disabled={correctionM.isPending}
                    aria-describedby={episodeEditError ? "memory-correction-hint memory-correction-error" : "memory-correction-hint"}
                  />
                  <p id="memory-correction-hint" className="text-xs leading-relaxed text-muted-foreground">
                    保存后更新检索关键词，并移除旧内容派生的图谱关联。
                  </p>
                  {episodeEditError ? <p id="memory-correction-error" role="alert" className="text-sm text-destructive">{episodeEditError}</p> : null}
                </form>
                <DialogFooter className="ai-memory-workbench__dialog-footer">
                  <Button type="button" size="sm" variant="ghost" disabled={correctionM.isPending} onClick={cancelCorrection}>
                    取消
                  </Button>
                  <Button type="submit" size="sm" form="memory-correction-form" disabled={!canCorrect}>
                    {correctionM.isPending ? "保存中…" : "保存"}
                  </Button>
                </DialogFooter>
              </>
            ) : (
              <>
                <div className="ai-memory-workbench__dialog-body min-h-0 space-y-2">
                  <p className="ai-growth-primary-text whitespace-pre-wrap break-words text-sm leading-relaxed">
                    {openRecord.content || "这条记录没有附加说明。"}
                  </p>
                  {openRecord.keywords ? <p className="break-words text-xs text-muted-foreground">关键词：{openRecord.keywords}</p> : null}
                </div>
                {openRecord.editableEpisodeId ? <DialogFooter className="ai-memory-workbench__dialog-footer">
                  <Button ref={editAction} type="button" size="sm" variant="outline" icon={Pencil}
                    onClick={() => beginCorrection(openRecord)}>更正内容</Button>
                </DialogFooter> : null}
              </>
            )}
          </DialogContent>
        ) : null}
      </Dialog>
      {confirmDialog}
    </div>
  );
}
function MemoryScopeSummary({ scopeName, stats, error }: {
  scopeName: string;
  stats: MemoryGraphStats | undefined;
  error: boolean;
}) {
  return (
    <Card className="min-w-0 shadow-none">
      <CardHeader className="border-b p-4">
        <CardTitle className="text-sm">记忆范围</CardTitle>
        <CardDescription>{scopeName}</CardDescription>
      </CardHeader>
      <CardContent className="px-4 py-3">
        {stats ? (
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between gap-2"><dt>记忆条目</dt><dd className="tabular-nums">{num(stats.episode_count).toLocaleString()}</dd></div>
            <div className="flex justify-between gap-2"><dt>{scopeName === "全部群聊及全局记忆" ? "全局图谱实体" : "图谱实体"}</dt><dd className="tabular-nums">{num(stats.entity_count).toLocaleString()}</dd></div>
            <div className="flex justify-between gap-2"><dt>{scopeName === "全部群聊及全局记忆" ? "全局图谱有效关系" : "有效关系"}</dt><dd className="tabular-nums">{num(stats.active_edge_count).toLocaleString()}</dd></div>
          </dl>
        ) : <p className="text-sm text-muted-foreground">{error ? "暂时无法读取统计。" : "正在读取范围统计…"}</p>}
        <p className="mt-3 border-t pt-3 text-xs leading-5 text-muted-foreground">此处按接口返回统计（记忆最多 200 条），不随关键词筛选变化。</p>
      </CardContent>
    </Card>
  );
}

function MemorySearchHit({ record, onRead }: {
  record: ReadableRecord;
  onRead: (record: ReadableRecord, trigger: HTMLButtonElement) => void;
}) {
  return (
    <button type="button" className="console-route-link flex w-full min-w-0 items-center gap-2 border px-2.5 py-2 text-left"
      onClick={({ currentTarget }) => onRead(record, currentTarget)}>
      <span className="min-w-0 flex-1">
        {record.title ? <strong className="block break-words font-medium">{record.title}</strong> : null}
        {record.content ? <span className="line-clamp-2 break-words">{record.content}</span> : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

function MemorySearchField({ label, query, onChange }: {
  label: string;
  query: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative min-w-[9rem] flex-1 basis-[12rem]">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 z-[1] size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
        strokeWidth={1.75}
        aria-hidden
      />
      <Input
        type="search"
        className={CHROME_SEARCH_INPUT}
        placeholder={`${label}…`}
        aria-label={label}
        autoComplete="off"
        value={query}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function MemoryRecordSelect({ value, onChange }: {
  value: MemoryRecordType;
  onChange: (value: MemoryRecordType) => void;
}) {
  return (
    <Select value={value} onValueChange={(type) => onChange(type as MemoryRecordType)}>
      <SelectTrigger aria-label="记录类型" className="w-[7.5rem]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {MEMORY_RECORD_TYPES.map(({ id, label }) => (
          <SelectItem key={id} value={id}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
