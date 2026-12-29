import { useCallback, useDeferredValue, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ChevronDown,
  Crosshair,
  Download,
  Ellipsis,
  GitBranchPlus,
  Layers,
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
} from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { ObservationReview } from "./ObservationReview";
import {
  postConversationKernelMemory,
  postConversationKernelMemoryClear,
  postConversationKernelMemoryCorrect,
  postConversationKernelMemoryDelete,
  postConversationKernelMemoryLifecycle,
  postConversationKernelMemoryRetrieve,
  postConversationKernelMemoryTrashPurge,
  postConversationKernelMemoryTrashRestore,
  fetchConversationKernelMemoryTrash,
} from "@/api/fullConsole";
import {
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
} from "@/api/memoryGraphApi";
import { useDraftProtection } from "@/components/DraftProtection";
import { useAiGovernanceScope } from "@/components/ai/AiGovernanceScope";
import { memoryNodeKindLabel } from "@/components/ai/MemoryForceGraph";
import StateBlock from "@/components/StateBlock";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import ConsolePagerBar from "@/components/ConsolePagerBar";
import { slicePage } from "@/utils/paginate";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { scrollShellMainToElement } from "@/utils/preserveShellScroll";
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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import SegTabs from "@/components/SegTabs";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { MEMORY_GRAPH_PANELS, MEMORY_MAINTENANCE_PANELS, memoryPanelFromSearch, memoryPanelSearch, memorySettingsLink, type MemoryPanel as TabId } from "./memoryNavigation";

import { type ReadableRecord, episodeRecord, relativeTimeAgo, formatTs, memorySourceLabel } from "./memoryRecordPresentation";
import MemoryRecordReader from "./MemoryRecordReader";
import { SectionErrorBoundary } from "@/components/SectionErrorBoundary";
import MemoryGraphPanel from "./MemoryGraphPanel";
import { MemoryScopeSummary, MemorySearchHit, MemorySearchField, MemoryRecordSelect, type MemoryRecordType } from "./MemoryQueryControls";
import MemoryConversationReview from "./MemoryConversationReview";

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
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
  const tab = memoryPanelFromSearch(params);
  const setTab = (next: TabId) => {
    if (next !== tab) setParams((current) => memoryPanelSearch(current, next));
  };
  const panelHref = (panel: TabId) => `?${memoryPanelSearch(params, panel).toString()}`;
  const bot = scope?.botId ?? 0;
  const group = scope?.groupId ?? null;

  if (bot <= 0) {
    return <p className="text-sm text-muted-foreground">请先选择机器人</p>;
  }
  // Keep drafts, search results and pending dialogs isolated by Bot and group.
  return <MemoryWorkspace key={`${bot}:${group ?? "global"}`} bot={bot} group={group} tab={tab} setTab={setTab} panelHref={panelHref} />;
}

function MemoryWorkspace({ bot, group, tab, setTab, panelHref }: {
  bot: number;
  group: number | null;
  tab: TabId;
  setTab: (tab: TabId) => void;
  panelHref: (tab: TabId) => string;
}) {
  const qc = useQueryClient();
  const location = useLocation();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const activePanel = tab === "scopes" ? "import" : tab;
  const [trashKind, setTrashKind] = useState<"memory" | "entities" | "edges" | "categories">("memory");
  const graphSection = MEMORY_GRAPH_PANELS.some(({ id }) => id === activePanel);
  const maintenanceSection = MEMORY_MAINTENANCE_PANELS.some(({ id }) => id === activePanel);
  const panels = graphSection ? MEMORY_GRAPH_PANELS : maintenanceSection ? MEMORY_MAINTENANCE_PANELS : null;
  const scopesOpen = tab === "scopes";
  const [episodeQuery, setEpisodeQuery] = useState("");
  const [source, setSource] = useState("");
  const [entityQuery, setEntityQuery] = useState("");
  const [speakersOnly, setSpeakersOnly] = useState(false);
  const [edgeQuery, setEdgeQuery] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");
  const episodeFilter = useDeferredValue(episodeQuery.trim());
  const entityFilter = useDeferredValue(entityQuery.trim());
  const [recordType, setRecordType] = useState<"all" | "episodes">("episodes");
  const recordsOpen = tab === "episodes" || tab === "entities" || tab === "edges";
  const selectedType = tab === "entities" || tab === "edges" ? tab : recordType;
  function selectRecordType(value: MemoryRecordType) {
    if (value === "entities" || value === "edges") {
      setTab(value);
    } else {
      setRecordType(value);
      setTab("episodes");
    }
  }
  const queryResultsStart = useRef<HTMLDivElement>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [openRecord, setOpenRecord] = useState<ReadableRecord | null>(null);
  const recordTrigger = useRef<HTMLButtonElement | null>(null);
  const [draft, setDraft] = useState("");
  const [episodeDraft, setEpisodeDraft] = useState<string | null>(null);
  const [episodeEditError, setEpisodeEditError] = useState("");
  // Route blockers run before the selected panel changes; a confirmed transition
  // discards that panel's unsaved record draft, but retains its search filters.
  useEffect(() => {
    setDraft("");
    setComposeOpen(false);
    setOpenRecord(null);
    setEpisodeDraft(null);
    setEpisodeEditError("");
  }, [tab]);
  useDraftProtection(Boolean(draft.trim() || (episodeDraft != null && episodeDraft.trim() !== openRecord?.content.trim())), ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search);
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
  const [retrieveQuery, setRetrieveQuery] = useState("");
  const [retrieveResult, setRetrieveResult] = useState<Record<string, unknown> | null>(null);
  const [correctionPreviewing, setCorrectionPreviewing] = useState(false);
  const [deletePreviewingId, setDeletePreviewingId] = useState<number | null>(null);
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
    episodes: MemoryEpisode[];
    entities: { id: string; name: string; summary?: string }[];
    edges: { id: string; fact: string }[];
  } | null>(null);

  const statsQ = useQuery({
    queryKey: ["memory-graph-stats", bot || null, group],
    enabled: recordsOpen || tab === "overview" || tab === "categories",
    queryFn: () => fetchMemoryGraphStats({ botId: bot, groupId: group }),
  });
  const episodesQ = useQuery({
    queryKey: ["memory-graph-episodes", bot, group, episodeFilter, source],
    enabled: tab === "episodes" && recordType === "episodes",
    queryFn: () =>
      fetchMemoryGraphEpisodes({ botId: bot, groupId: group, query: episodeFilter, limit: 50, ...(source && { source }) }),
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
    enabled: scopesOpen,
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
    retry: 2,
    queryFn: () => fetchMemoryGraphTrash({ botId: bot, groupId: group, limit: 100 }),
  });
  const memTrashQ = useQuery({
    queryKey: ["conversation-kernel-memory-trash", bot || null, group],
    enabled: tab === "trash",
    retry: 2,
    queryFn: () => fetchConversationKernelMemoryTrash({ botId: bot, groupId: group }),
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
      qc.invalidateQueries({ queryKey: ["conversation-kernel-memory-trash"] }),
      qc.invalidateQueries({ queryKey: ["memory-timeline"] }),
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
    mutationFn: (input: { id: number; botId: number }) => postConversationKernelMemoryDelete(input),
    onSuccess: async () => {
      notifyOk("记忆条目已移至回收站");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const memTrashRestoreM = useMutation({
    mutationFn: ({ trashId }: { trashId: string }) =>
      postConversationKernelMemoryTrashRestore({ trashId, botId: bot, groupId: group }),
    onSuccess: async () => {
      notifyOk("已从回收站恢复记忆条目");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const memTrashPurgeM = useMutation({
    mutationFn: ({ trashId }: { trashId: string }) =>
      postConversationKernelMemoryTrashPurge({ trashId, botId: bot }),
    onSuccess: async () => {
      notifyOk("已彻底删除回收站条目");
      await invalidateGraph();
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const retrieveM = useMutation({
    mutationFn: (query: string) => postConversationKernelMemoryRetrieve({ botId: bot, groupId: group, query }),
    onSuccess: (data) => setRetrieveResult(data),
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
    onError: (error) => setEpisodeEditError(axiosErrorDetail(error) || "更正失败，请重试"),
  });
  const correctionContent = episodeDraft?.trim() ?? "";
  const canCorrect = !!openRecord?.editableEpisodeId && !!correctionContent
    && correctionContent !== openRecord.content.trim() && !correctionM.isPending && !correctionPreviewing;

  async function previewAndCorrect() {
    if (!openRecord?.editableEpisodeId || !canCorrect) return;
    setEpisodeEditError("");
    setCorrectionPreviewing(true);
    try {
      const preview = await postConversationKernelMemoryCorrect({
        id: openRecord.editableEpisodeId,
        botId: bot,
        content: correctionContent,
        dryRun: true,
      });
      const graph = preview.graph && typeof preview.graph === "object"
        ? preview.graph as Record<string, unknown>
        : {};
      const accepted = await confirm({
        title: "确认更正记忆",
        subtitle: "旧内容将不再参与检索，并移除旧内容派生的图谱关联",
        warnings: [
          `图谱影响：匹配 ${num(graph.matched)} 条，解除 ${num(graph.detached)} 条，失效 ${num(graph.invalidated)} 条`,
        ],
        confirmLabel: "确认更正",
      });
      if (accepted) correctionM.mutate({ id: openRecord.editableEpisodeId, botId: bot, content: correctionContent });
    } catch (error) {
      setEpisodeEditError(axiosErrorDetail(error) || "预览失败，请重试");
    } finally {
      setCorrectionPreviewing(false);
    }
  }

  async function previewAndDeleteEpisode(entryId: number) {
    if (deleteEpisodeM.isPending || deletePreviewingId != null) return;
    setDeletePreviewingId(entryId);
    try {
      const preview = await postConversationKernelMemoryDelete({ id: entryId, botId: bot, dryRun: true });
      const graph = preview.graph && typeof preview.graph === "object"
        ? preview.graph as Record<string, unknown>
        : {};
      const accepted = await confirm({
        title: "删除记忆条目",
        subtitle: "删除这条记忆？条目会移入回收站，可稍后恢复",
        warnings: [
          `图谱影响：匹配 ${num(graph.matched)} 条，解除 ${num(graph.detached)} 条，失效 ${num(graph.invalidated)} 条`,
        ],
        confirmLabel: "删除记忆",
      });
      if (accepted) deleteEpisodeM.mutate({ id: entryId, botId: bot });
    } catch (error) {
      notifyErr(axiosErrorDetail(error) || "预览删除影响失败，请重试");
    } finally {
      setDeletePreviewingId(null);
    }
  }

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
        notifyErr("记忆存储不可用，未删除条目");
        return;
      }
      notifyOk(`已清空 ${num(result.deleted)} 条记忆，可在回收站恢复`);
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
        notifyErr(data.error === "daily budget exhausted" ? "今日抽取额度已用完" : "图谱抽取未完成，请检查模型和记忆存储状态");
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
        notifyErr("图谱分类未能重建，请检查记忆存储状态");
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
        notifyErr("没有导入图谱，请检查记忆存储状态");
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
        warnings: ["此操作不可恢复"],
        confirmLabel: "彻底删除",
      }))
    )
      return;
    trashPurgeM.mutate({ kind, id, botId: bot });
  }


  const entities = entitiesQ.data?.items ?? [];
  const visibleEntities = speakersOnly ? entities.filter(entity => entity.is_speaker) : entities;
  const edges = edgesQ.data?.items ?? [];
  const edgeKeyword = edgeQuery.trim().toLocaleLowerCase();
  const filteredEdges = edgeKeyword ? edges.filter((edge) => {
    const source = entities.find((item) => item.id === edge.source_entity_id)?.name;
    const target = entities.find((item) => item.id === edge.target_entity_id)?.name;
    return [edge.fact, source, target, edge.source_entity_id, edge.target_entity_id]
      .some((part) => part?.toLocaleLowerCase().includes(edgeKeyword));
  }) : edges;
  const episodes = episodesQ.data?.items ?? [];
  const categories = categoriesQ.data?.items ?? [];
  const categoryKeyword = categoryQuery.trim().toLocaleLowerCase();
  const groupedCategories = groupCategoriesByLayer(categoryKeyword ? categories.filter(category =>
    [category.name, category.summary].some(value => value?.toLocaleLowerCase().includes(categoryKeyword))
  ) : categories);
  const filteredCategories = groupedCategories.flatMap(({ items }) => items);
  const categoryPager = useConsoleLocalPager(filteredCategories.length, categoryKeyword);
  const categoriesByLayer = groupCategoriesByLayer(slicePage(filteredCategories, categoryPager.page, categoryPager.pageSize));
  const trash = trashQ.data;
  const trashedEpisodes = memTrashQ.data?.items ?? [];
  const trashedEntities = trash?.entities ?? [];
  const trashedEdges = trash?.edges ?? [];
  const trashedCategories = trash?.categories ?? [];
  const episodeTrashPager = useConsoleLocalPager(trashedEpisodes.length, "episode-trash");
  const entityTrashPager = useConsoleLocalPager(trashedEntities.length, "entity-trash");
  const edgeTrashPager = useConsoleLocalPager(trashedEdges.length, "edge-trash");
  const categoryTrashPager = useConsoleLocalPager(trashedCategories.length, "category-trash");
  const scopes = scopesQ.data?.items ?? [];
  const scopePager = useConsoleLocalPager(scopes.length, "memory-scopes");
  const matchingSearch = searchHits?.query === episodeQuery.trim() ? searchHits : null;
  const searchGroups: { label: string; records: ReadableRecord[] }[] = matchingSearch ? [
    { label: "记忆条目", records: matchingSearch.episodes.map(episodeRecord) },
    { label: "实体", records: matchingSearch.entities.map(e => ({ kind: "实体", id: e.id, title: e.name, content: e.summary || "" })) },
    { label: "关系", records: matchingSearch.edges.map(e => ({ kind: "关系", id: e.id, content: e.fact })) },
  ] : [];
  const searchRecords = searchGroups.flatMap(({ label, records }) => records.map(record => ({ label, record })));
  const loadedCount = selectedType === "all" ? searchRecords.length : selectedType === "entities" ? visibleEntities.length
    : selectedType === "edges" ? filteredEdges.length : episodes.length;
  const paginationKey = JSON.stringify([selectedType, episodeFilter, source, entityFilter, speakersOnly, edgeKeyword, includeInvalidEdges, selectedType === "all" ? searchM.submittedAt : 0]);
  const queryPager = useConsoleLocalPager(loadedCount, paginationKey);
  const { page: queryPage, pageSize: queryPageSize } = queryPager;
  const searchPage = slicePage(searchRecords, queryPage, queryPageSize);
  const changeQueryPage = (page: number) => {
    queryPager.onPageChange(page);
    const anchor = queryResultsStart.current;
    anchor?.focus({ preventScroll: true });
    scrollShellMainToElement(anchor);
  };
  const scopeName = group == null ? "全部群聊及全局记忆" : `群 ${group}`;
  const graphSettingsHref = memorySettingsLink(location.search, "graph");
  const graphScopeName = group == null ? "全局图谱（不含各群图谱）" : `群 ${group}`;
  const queryScope = tab === "entities" || tab === "edges" ? graphScopeName : scopeName;
  const resultQuery = tab === "entities" ? entitiesQ : tab === "edges" ? edgesQ : episodesQ;
  const countLabel = `已载入 ${loadedCount} 条 · 单次最多 ${tab === "entities" ? 80 : tab === "edges" ? 100 : 50} 条`;

  async function rebuildCategories() {
    if (await confirm({
      title: "重建分类层级",
      subtitle: `范围：${graphScopeName}`,
      warnings: ["旧分类会被移入回收站，重建过程可能调用模型"],
      confirmLabel: "确认重建",
    })) hierRebuildM.mutate({ botId: bot, groupId: group });
  }

  function readRecord(record: ReadableRecord, trigger: HTMLButtonElement) {
    recordTrigger.current = trigger;
    setOpenRecord(record);
  }

  return (
    <div className={activePanel === "graph" ? "memory-map-layout" : "min-w-0 space-y-3"}>
      {panels ? (
        <div className={`ai-memory-panel-heading console-control-row console-control-row--compact${maintenanceSection ? " ai-memory-panel-heading--maintenance" : ""}`}>

          <nav aria-label={maintenanceSection ? "维护工具" : "图谱分区"} className="seg-tabs--routes ui-tabs-list--compact seg-tabs--inset ai-growth-tabs ai-memory-panel-links">
            {panels.map(({ id, label }) => (
              <Link key={id} to={panelHref(id)} aria-current={id === activePanel ? "page" : undefined}
                className="console-route-link inline-flex items-center px-2.5 text-sm font-medium">{label}</Link>
            ))}
          </nav>
          {maintenanceSection ? (
            <Button asChild variant="outline" size="sm" className="shrink-0">
              <Link to={memorySettingsLink(location.search, "retrieve")}>记忆设置</Link>
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className={activePanel === "graph" ? "contents" : "min-w-0"}>
        <MemoryPanelContent active={activePanel} value="overview" aria-label="索引与抽取" className="space-y-3">
          <Card className="shadow-none">
            <CardHeader>
              <CardTitle withIcon><PanelTitleIcon icon={Crosshair} />当前范围</CardTitle>
              <CardDescription>
                {group == null
                  ? "条目按全部群聊及全局记忆统计，图谱仅统计全局；条目最多统计最近 200 条"
                  : `当前群 ${group} · 条目最多统计最近 200 条`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <StateBlock loading={statsQ.isLoading} error={statsQ.error}>
                {statsQ.data ? (
                  <dl className="ai-memory-index-counts">
                    {([
                      ["记忆条目", statsQ.data.episode_count],
                      ["实体", statsQ.data.entity_count],
                      ["有效关系", statsQ.data.active_edge_count],
                      ["分类", statsQ.data.category_count],
                    ] as const).map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{num(value).toLocaleString()}</dd></div>
                    ))}
                  </dl>
                ) : null}
              </StateBlock>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
              <div>
                <CardTitle withIcon><PanelTitleIcon icon={Layers} />分层分类</CardTitle>
                <CardDescription>从当前记忆抽取图谱并分层归类</CardDescription>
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
                      subtitle: `从${scopeName}选择最近最多 20 条记忆，抽取结果写回条目所在范围`,
                      warnings: ["抽取会把所选记忆文本发给配置的模型，可能消耗额度"],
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
                  <div className="rounded-pallas-md border border-[var(--foundation-panel-edge)] px-3 py-2">
                    <div className="text-xs text-muted-foreground">当前层数</div>
                    <div className="font-medium">{num(hierQ.data?.max_layer)}</div>
                  </div>
                  <div className="rounded-pallas-md border border-[var(--foundation-panel-edge)] px-3 py-2">
                    <div className="text-xs text-muted-foreground">上次重建</div>
                    <div className="font-medium">{formatTs(hierQ.data?.last_rebuild_at)}</div>
                  </div>
                  <div className="rounded-pallas-md border border-[var(--foundation-panel-edge)] px-3 py-2 sm:col-span-1">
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
        </MemoryPanelContent>

        <MemoryPanelContent active={activePanel} value="tuning" aria-label="检索调优" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle withIcon><PanelTitleIcon icon={Search} />检索调优</CardTitle>
              <CardDescription>
                预览当前范围召回的记忆与注入文本，不会写入
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const value = retrieveQuery.trim();
                  if (value) retrieveM.mutate(value);
                }}
              >
                <Input
                  className="min-w-0 flex-1 basis-56"
                  aria-label="检索测试问题"
                  placeholder="例如：我们之前约好什么时候开黑？"
                  value={retrieveQuery}
                  onChange={(event) => setRetrieveQuery(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={!retrieveQuery.trim() || retrieveM.isPending}>
                  {retrieveM.isPending ? "检索中…" : "预览检索"}
                </Button>
              </form>
              {retrieveResult ? (
                <div className="space-y-3 text-sm">
                  <p className="text-xs text-muted-foreground">
                    命中 {num(retrieveResult.hit_count)} 条 · 查询：{String(retrieveResult.query || "")}
                  </p>
                  {Array.isArray(retrieveResult.hits) && retrieveResult.hits.length ? (
                    <ul className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)] text-xs">
                      {(retrieveResult.hits as Array<Record<string, unknown>>).map((hit, index) => (
                        <li key={String(hit.id ?? index)} className="space-y-1 px-3 py-2">
                          <div className="break-words text-sm">{String(hit.content || "")}</div>
                          <div className="flex flex-wrap gap-x-2 text-muted-foreground">
                            <span>来源：{String(hit.source || "记忆")}</span>
                            <span>相关度：{Number(hit.score ?? 0).toFixed(2)}</span>
                            {hit.weight != null ? <span>权重：{Number(hit.weight).toFixed(2)}</span> : null}
                            {hit.frozen ? <span>已冻结</span> : null}
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="text-xs text-muted-foreground">这次查询没有召回任何记忆</p>}
                  {retrieveResult.prompt_text ? (
                    <details className="rounded-pallas-md border border-[var(--foundation-panel-edge)] px-3 py-2 text-xs">
                      <summary className="cursor-pointer font-medium text-foreground">查看注入系统的记忆文本</summary>
                      <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words font-mono text-xs text-muted-foreground">
                        {String(retrieveResult.prompt_text)}
                      </pre>
                    </details>
                  ) : null}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">输入问题，查看检索命中、权重与提示词</p>
              )}
            </CardContent>
          </Card>
        </MemoryPanelContent>

        <MemoryPanelContent active={activePanel} value="graph" aria-label="图谱视图" className="memory-map-panel">
          <SectionErrorBoundary key={`${bot}:${group ?? "all"}`}>
            <MemoryGraphPanel bot={bot} group={group} scopeName={scopeName} graphScopeName={graphScopeName} settingsHref={graphSettingsHref} />
          </SectionErrorBoundary>
        </MemoryPanelContent>

        {recordsOpen && <section data-state="active" aria-label="记忆查询" tabIndex={-1} className="ai-memory-workbench">
          <Card className="min-w-0 overflow-hidden shadow-none">
            <h3 className="sr-only">{tab === "entities" ? "实体" : tab === "edges" ? "关系" : "记忆条目"}</h3>
            <form
              className="ai-memory-query console-control-row console-control-row--compact grid items-center gap-2 border-b border-b-[var(--surface-divider)] px-4 py-3 sm:px-5"
              aria-label="记忆查询"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                if (selectedType === "all" && episodeQuery.trim() && !searchM.isPending) {
                  searchM.mutate({ botId: bot, groupId: group, query: episodeQuery.trim() });
                }
              }}
            >
              <div className="ai-memory-query__search-actions">
                {tab === "entities" ? (
                  <MemorySearchField label="筛选实体" query={entityQuery} onChange={setEntityQuery} />
                ) : tab === "edges" ? (
                  <MemorySearchField label="筛选已加载关系" query={edgeQuery} onChange={setEdgeQuery} />
                ) : <MemorySearchField
                  label={recordType === "episodes" ? "筛选记忆条目" : "跨类型搜索关键词"}
                  query={episodeQuery}
                  onChange={(query) => {
                    setEpisodeQuery(query);
                    if (searchM.isError) searchM.reset();
                  }}
                />}
                {selectedType === "all" ? (
                  <Button type="submit" size="sm" icon={Search} className="shrink-0" disabled={!episodeQuery.trim() || searchM.isPending}>
                    查询
                  </Button>
                ) : null}
                <Button
                  type="button"
                  icon={Plus}
                  size="sm"
                  variant="outline"
                  className="shrink-0 whitespace-nowrap"
                  aria-expanded={composeOpen}
                  aria-controls="memory-record-compose"
                  onClick={() => setComposeOpen(!composeOpen)}
                >
                  {composeOpen ? "收起" : tab === "entities" ? "新建实体" : tab === "edges" ? "新建关系" : "写入记忆"}
                </Button>
              </div>
              <div className="ai-memory-query__filters">
                <MemoryRecordSelect value={selectedType} onChange={selectRecordType} />
                {selectedType === "episodes" && (
                  <div className="min-w-0">
                    <Select
                      value={source || "all"}
                      onValueChange={(value) => setSource(value === "all" ? "" : value)}
                    >
                      <SelectTrigger aria-label="记忆来源">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">全部来源</SelectItem>
                        <SelectItem value="auto_ip_knowledge">IP 知识</SelectItem>
                        <SelectItem value="auto_episode">群聊事件</SelectItem>
                        <SelectItem value="auto_episode_summary">群聊摘要</SelectItem>
                        <SelectItem value="teach">明确教导</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                {selectedType === "entities" && (
                  <div className="flex items-center gap-2">
                    <Switch id="speaker-entities" checked={speakersOnly} onCheckedChange={setSpeakersOnly} />
                    <Label htmlFor="speaker-entities" className="text-xs font-normal">仅发言者</Label>
                  </div>
                )}
                {selectedType === "edges" && (
                  <div className="flex items-center gap-2">
                    <Switch id="include-invalid-edges" checked={includeInvalidEdges} onCheckedChange={setIncludeInvalidEdges} />
                    <Label htmlFor="include-invalid-edges" className="text-xs font-normal">显示失效关系</Label>
                  </div>
                )}
              </div>
            </form>
            <div id="memory-record-compose" hidden={!composeOpen} className="space-y-2 border-b border-b-[var(--surface-divider)] p-4 sm:p-5">
              <p className="text-xs text-muted-foreground">写入范围：{queryScope}</p>
              {tab === "entities" ? (
                <div className="flex flex-wrap gap-2">
                  <Input className="min-w-[10rem] flex-1" aria-label="实体名称" placeholder="实体名称"
                    value={entityName} onChange={(e) => setEntityName(e.target.value)} />
                  <Button size="sm" icon={Plus} disabled={!entityName.trim() || entityM.isPending}
                    onClick={() => entityM.mutate({ botId: bot, groupId: group, name: entityName.trim() })}>
                    添加
                  </Button>
                </div>
              ) : tab === "edges" ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Input aria-label="起点实体 ID" placeholder="起点实体 ID" value={edgeSource}
                      onChange={(e) => setEdgeSource(e.target.value)} />
                    <Input aria-label="终点实体 ID" placeholder="终点实体 ID" value={edgeTarget}
                      onChange={(e) => setEdgeTarget(e.target.value)} />
                  </div>
                  <Input aria-label="关系说明" placeholder="关系说明" value={edgeFact}
                    onChange={(e) => setEdgeFact(e.target.value)} />
                  <Button size="sm" icon={GitBranchPlus}
                    disabled={!edgeFact.trim() || !edgeSource.trim() || !edgeTarget.trim() || edgeM.isPending}
                    onClick={() => edgeM.mutate({
                      botId: bot, groupId: group, fact: edgeFact.trim(),
                      sourceEntityId: edgeSource.trim(), targetEntityId: edgeTarget.trim(),
                    })}>
                    添加关系
                  </Button>
                </div>
              ) : <>
              <Label htmlFor="memory-episode-draft">记忆内容</Label>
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
              </>}
            </div>
            <div ref={queryResultsStart} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-1.5 border-b border-b-[var(--surface-divider)] bg-pallas-muted/20 px-4 py-2 text-xs text-muted-foreground sm:px-5">
              <span className="font-medium text-foreground">查询结果{group == null ? ` · ${queryScope}` : ""}</span>
              <span role="status">
                {selectedType !== "all"
                  ? resultQuery.isFetching ? "正在读取…" : resultQuery.isError ? "暂时无法读取" : countLabel
                  : searchM.isPending ? "正在搜索…" : matchingSearch ? `已载入 ${loadedCount} 条` : "输入关键词后查询"}
              </span>
            </div>
            <CardContent className="p-0">
              {selectedType === "all" ? (
                <StateBlock loading={searchM.isPending} error={searchM.error}>
                  {matchingSearch ? (
                    <div className="space-y-3 p-4 text-sm sm:p-5">
                      <p className="break-words text-xs text-muted-foreground">
                        “{matchingSearch.query}”的搜索结果
                      </p>
                      {searchPage.length ? searchGroups.map(({ label, records }) => {
                        const rows = searchPage.filter(hit => hit.label === label);
                        return rows.length ? <div key={label} className="space-y-1.5">
                          <div className="mb-1 text-xs text-muted-foreground">{label} · {records.length}</div>
                          {rows.map(({ record }) => <MemorySearchHit key={record.id} record={record} onRead={readRecord} />)}
                        </div> : null;
                      }) : <p className="p-3 text-muted-foreground">暂无匹配结果</p>}
                    </div>
                  ) : (
                    <p className="p-6 text-center text-sm text-muted-foreground">输入关键词后，按记录类型查询当前作用域</p>
                  )}
                </StateBlock>
              ) : selectedType === "episodes" ? (
                <StateBlock loading={episodesQ.isLoading} error={episodesQ.error}>
                  {episodes.length ? (
                    <ul aria-label="记忆条目" className="divide-y divide-[var(--surface-divider)]">
                      {slicePage(episodes, queryPage, queryPageSize).map((item) => (
                        <li key={item.id} className="flex items-center gap-2 px-4 py-2.5 hover:bg-muted/40 focus-within:bg-muted/40 sm:gap-3 sm:px-5">
                          <button type="button" className="ai-memory-workbench__record min-w-0 flex-1 space-y-1 text-left"
                            aria-label={`查看记忆条目 ${item.id}`}
                            onClick={({ currentTarget }) => readRecord(episodeRecord(item), currentTarget)}>
                            <span className="ai-growth-primary-text line-clamp-2 break-words text-sm font-medium leading-relaxed">{item.content}</span>
                            <span className="block break-words text-xs text-muted-foreground">
                              {memorySourceLabel(item.source)}
                              {item.group_id && item.group_id !== group ? ` · 群 ${item.group_id}` : null}
                              {" · "}<span title={formatTs(item.updated_at ?? item.created_at)}>{relativeTimeAgo(item.updated_at ?? item.created_at)}</span>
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
                                    subtitle: `抽取结果写入 ${graphScopeName}`,
                                    warnings: ["记忆文本会发送给配置的模型，可能消耗额度"],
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
                                disabled={deleteEpisodeM.isPending || deletePreviewingId === Number(item.id)}
                                onSelect={() => void previewAndDeleteEpisode(Number(item.id))}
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
                      {episodeFilter ? "没有匹配的记忆条目" : "当前范围还没有记忆条目"}
                    </p>
                  )}
                </StateBlock>
              ) : selectedType === "entities" ? (
              <StateBlock loading={entitiesQ.isLoading} error={entitiesQ.error}>
                <div aria-label="实体列表" role="region" className="divide-y divide-[var(--surface-divider)] empty:hidden">
                  {slicePage(visibleEntities, queryPage, queryPageSize).map((ent) => (
                    <div key={ent.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm sm:px-5">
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
                            warnings: ["关联的关系可能失效"],
                            confirmLabel: "删除实体",
                          })) entityDelM.mutate({ id: ent.id, botId: bot });
                        }}
                      >
                        删除
                      </Button>
                    </div>
                  ))}
                </div>
                {!visibleEntities.length ? (
                  <p className="p-6 text-center text-sm text-muted-foreground">{speakersOnly || entityFilter ? "没有匹配的实体" : "暂无实体"}</p>
                ) : null}
              </StateBlock>
              ) : (
              <StateBlock loading={edgesQ.isLoading} error={edgesQ.error}
                empty={!filteredEdges.length} emptyText={edgeQuery.trim() ? "没有匹配的关系" : "暂无关系记录"}>
                <div aria-label="关系列表" role="region" className="divide-y divide-[var(--surface-divider)] empty:hidden">
                  {slicePage(filteredEdges, queryPage, queryPageSize).map((edge) => {
                    const src = entities.find((e) => e.id === edge.source_entity_id)?.name;
                    const tgt = entities.find((e) => e.id === edge.target_entity_id)?.name;
                    const invalid = edge.invalid_at != null;
                    return (
                      <div
                        key={edge.id}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm sm:px-5"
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
                              className="px-2 text-xs"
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
                </div>
              </StateBlock>
              )}
            </CardContent>
            {loadedCount > 0 && !(selectedType === "all"
              ? searchM.isPending || searchM.isError
              : resultQuery.isLoading || resultQuery.isError) && (
              <div className="border-t border-[var(--surface-divider)] px-4 py-3 sm:px-5">
                <ConsolePagerBar {...queryPager} embedded onPageChange={changeQueryPage} />
              </div>
            )}
          </Card>
          <aside aria-label="记忆范围概况">
            <MemoryScopeSummary scopeName={scopeName} stats={statsQ.data} error={statsQ.isError} />
          </aside>
        </section>}

        {activePanel === "episodes" && group ? (
          <div className="mt-3">
            <ObservationReview key={`${bot}:${group}`} bot={bot} group={group} />
          </div>
        ) : null}

        <MemoryPanelContent active={activePanel} value="categories" aria-label="图谱分类" className="space-y-3">
          <MemoryDisclosure label="新建分类" description="层级 1 到 16">
            <div className="flex flex-wrap gap-2">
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
            </div>
          </MemoryDisclosure>
          <Card>
            <CardHeader>
              <div className="flex min-w-0 items-center justify-between gap-2">
                <CardTitle withIcon><PanelTitleIcon icon={Layers} />分类</CardTitle>
                <Button asChild variant="outline" size="sm" className="shrink-0"><Link to={graphSettingsHref}>图谱设置</Link></Button>
              </div>
              <CardDescription>按名称或摘要筛选已加载的分类，最多 200 条</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="ai-memory-filters">
                <MemorySearchField label="筛选已加载分类" query={categoryQuery} onChange={setCategoryQuery} />
                <Button size="sm" variant="outline" icon={Layers} disabled={hierRebuildM.isPending}
                  onClick={() => void rebuildCategories()}>
                  重建分层
                </Button>
              </div>
              <StateBlock loading={categoriesQ.isLoading} error={categoriesQ.error}>
                <div className="space-y-4">
                  {categoriesByLayer.map(({ layer, items }) => (
                    <div key={layer}>
                      <div className="mb-2 text-xs font-medium text-muted-foreground">
                        第 {layer} 层 · {items.length} 个
                      </div>
                      <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)]">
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
                  {!categoriesByLayer.length ? (
                    <p className="text-sm text-muted-foreground">{categoryKeyword ? "没有匹配的分类" : "暂无分类信息"}</p>
                  ) : null}
                </div>
                {categoryPager.showPager && <ConsolePagerBar {...categoryPager} unit="个" />}
              </StateBlock>
            </CardContent>
          </Card>
        </MemoryPanelContent>

        <MemoryPanelContent active={activePanel} value="trash" aria-label="回收与清理" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle withIcon><PanelTitleIcon icon={Trash2} />回收站</CardTitle>
              <CardDescription>
                已删除的记忆、实体、分类与失效关系
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SegTabs
                ariaLabel="回收站类型"
                value={trashKind}
                tone="inset"
                size="toolbar"
                fullOnNarrow
                options={[
                  { value: "memory", label: `记忆条目 ${trashedEpisodes.length}` },
                  { value: "entities", label: `实体 ${trashedEntities.length}` },
                  { value: "edges", label: `关系 ${trashedEdges.length}` },
                  { value: "categories", label: `分类 ${trashedCategories.length}` },
                ]}
                onValueChange={(value) => setTrashKind(value as typeof trashKind)}
                className="mb-3"
              />
              <div className="space-y-4 text-sm">
                  <div className={trashKind === "memory" ? undefined : "hidden"}>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      记忆条目 · {memTrashQ.data ? (memTrashQ.data.items ?? []).length : "—"}
                    </div>
                    {memTrashQ.isLoading ? (
                      <p className="text-sm text-muted-foreground">正在读取记忆条目回收站…</p>
                    ) : memTrashQ.isError ? (
                      <TrashLoadError
                        label="记忆条目回收站"
                        error={memTrashQ.error}
                        onRetry={() => void memTrashQ.refetch()}
                      />
                    ) : (
                    <>
                    <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)]">
                      {slicePage(trashedEpisodes, episodeTrashPager.page, episodeTrashPager.pageSize).map((raw) => {
                        const trashId = String(raw.trash_id || "");
                        const entry = (raw.entry && typeof raw.entry === "object" ? raw.entry : {}) as Record<string, unknown>;
                        const content = String(entry.content || "");
                        return (
                          <div key={trashId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                            <div className="min-w-0">
                              <TruncatedText text={content} lines={2} />
                              <div className="text-xs text-muted-foreground">
                                原条目 #{String(entry.id || "—")} · 群 {String(entry.group_id || "全局")} · {formatTs(Number(raw.deleted_at || 0))}
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                className="px-2 text-xs"
                                icon={Undo2}
                                iconMotion="undo"
                                disabled={memTrashRestoreM.isPending}
                                onClick={() => memTrashRestoreM.mutate({ trashId })}
                              >
                                恢复
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                className="px-2 text-xs"
                                icon={Trash2}
                                disabled={memTrashPurgeM.isPending}
                                onClick={async () => {
                                  if (await confirm({
                                    title: "彻底删除回收站条目",
                                    subtitle: "彻底删除这条记忆条目？此操作不可恢复",
                                    confirmLabel: "彻底删除",
                                  })) memTrashPurgeM.mutate({ trashId });
                                }}
                              >
                                彻底删除
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                      {!(memTrashQ.data?.items ?? []).length ? (
                        <p className="p-3 text-muted-foreground">暂无已删除记忆条目</p>
                      ) : null}
                    </div>
                      {episodeTrashPager.showPager && <ConsolePagerBar {...episodeTrashPager} />}
                    </>
                    )}
                  </div>
                  {trashKind !== "memory" && trashQ.isLoading ? (
                    <p className="text-sm text-muted-foreground">正在读取图谱回收站…</p>
                  ) : trashKind !== "memory" && trashQ.isError ? (
                    <TrashLoadError
                      label="图谱回收站"
                      error={trashQ.error}
                      onRetry={() => void trashQ.refetch()}
                    />
                  ) : (
                  <>
                  <div className={trashKind === "entities" ? undefined : "hidden"}>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      实体 · {(trash?.entities ?? []).length}
                    </div>
                    <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)]">
                      {slicePage(trashedEntities, entityTrashPager.page, entityTrashPager.pageSize).map((ent) => (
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
                              className="px-2 text-xs"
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
                              className="px-2 text-xs"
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
                        <p className="p-3 text-muted-foreground">暂无已删除实体</p>
                      ) : null}
                    </div>
                      {entityTrashPager.showPager && <ConsolePagerBar {...entityTrashPager} />}
                  </div>
                  <div className={trashKind === "edges" ? undefined : "hidden"}>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      关系 · {(trash?.edges ?? []).length}
                    </div>
                    <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)]">
                      {slicePage(trashedEdges, edgeTrashPager.page, edgeTrashPager.pageSize).map((edge) => (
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
                            className="px-2 text-xs"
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
                        <p className="p-3 text-muted-foreground">暂无失效关系</p>
                      ) : null}
                    </div>
                      {edgeTrashPager.showPager && <ConsolePagerBar {...edgeTrashPager} />}
                  </div>
                  <div className={trashKind === "categories" ? undefined : "hidden"}>
                    <div className="mb-2 text-xs font-medium text-muted-foreground">
                      分类 · {(trash?.categories ?? []).length}
                    </div>
                    <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)]">
                      {slicePage(trashedCategories, categoryTrashPager.page, categoryTrashPager.pageSize).map((cat) => (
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
                              className="px-2 text-xs"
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
                              className="px-2 text-xs"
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
                        <p className="p-3 text-muted-foreground">暂无已删除分类</p>
                      ) : null}
                    </div>
                      {categoryTrashPager.showPager && <ConsolePagerBar {...categoryTrashPager} />}
                  </div>
                  </>
                  )}
                </div>
            </CardContent>
          </Card>
          <Card className="ai-memory-danger" role="region" aria-label="批量清理">
            <h3 className="flex items-center gap-1.5 px-5 pt-4 text-sm font-semibold text-destructive"><PanelTitleIcon icon={Trash2} />批量清理</h3>
            <CardHeader>
              <CardTitle>清理当前图谱</CardTitle>
              <CardDescription>仅清理图谱，保留记忆条目</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                size="sm"
                variant="destructive"
                icon={Trash2}
                disabled={clearGraphM.isPending}
                onClick={async () => {
                  if (await confirm({
                    title: "清空当前图谱",
                    subtitle: `范围：${graphScopeName}；实体、关系和分类将移入回收站，不会删除记忆条目`,
                    confirmLabel: "移至回收站",
                  })) clearGraphM.mutate({ botId: bot, groupId: group, hard: false });
                }}
              >
                清空当前图谱
              </Button>
            </CardContent>
            <CardHeader className="border-t">
              <CardTitle>清空记忆条目</CardTitle>
              <CardDescription>
                {group == null ? "删除当前机器人的全部记忆条目，包括每个群和全局；此操作不会清空图谱" : `仅删除群 ${group} 的记忆条目，不会清空图谱`}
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
                    warnings: ["条目会归档到回收站供恢复，超出回收站容量上限的旧归档会被淘汰"],
                    confirmLabel: "确认清空",
                  })) clearM.mutate({ botId: bot, groupId: group });
                }}
              >
                清空记忆条目
              </Button>
            </CardContent>
          </Card>
        </MemoryPanelContent>

        <MemoryPanelContent active={activePanel} value="import" aria-label="导入导出" className="space-y-3">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle withIcon><PanelTitleIcon icon={Crosshair} />记忆范围</CardTitle>
                <CardDescription>查看已有记忆的全局或群聊范围</CardDescription>
              </div>
              <Button size="sm" variant="outline" icon={ChevronDown} aria-expanded={scopesOpen}
                aria-controls="memory-scope-inventory" onClick={() => setTab(scopesOpen ? "import" : "scopes")}>
                {scopesOpen ? "收起范围" : "查看范围"}
              </Button>
            </CardHeader>
            <div id="memory-scope-inventory" hidden={!scopesOpen}>
            {scopesOpen ? <CardContent>
              <StateBlock loading={scopesQ.isLoading} error={scopesQ.error}>
                <div className="space-y-2">
                  {slicePage(scopes, scopePager.page, scopePager.pageSize).map((s) => (
                    <div
                      key={s.scope_key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-pallas-md border border-[var(--foundation-panel-edge)] px-3 py-2 text-sm"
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
                        className="px-2 text-xs"
                        icon={Trash2}
                        disabled={clearGraphM.isPending}
                        onClick={async () => {
                          if (await confirm({
                            title: "清空指定范围图谱",
                            subtitle: `范围：${s.scope_key}；实体、关系和分类将移入回收站，不会删除记忆条目`,
                            confirmLabel: "移至回收站",
                          })) clearGraphM.mutate({ botId: s.bot_id, groupId: s.group_id, hard: false });
                        }}
                      >
                        清空图谱
                      </Button>
                    </div>
                  ))}
                  {!(scopesQ.data?.items ?? []).length ? (
                    <p className="text-sm text-muted-foreground">还没有记忆范围记录</p>
                  ) : null}
                </div>
                {scopePager.showPager && <ConsolePagerBar {...scopePager} unit="项" />}
              </StateBlock>
            </CardContent> : null}
            </div>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle withIcon><PanelTitleIcon icon={Upload} />导入 JSON</CardTitle>
              <CardDescription>导入实体、关系与分类到所选范围，不含记忆条目</CardDescription>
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
                        notifyErr("JSON 必须是一个对象");
                        return;
                      }
                      if (!(await confirm({
                        title: "导入图谱数据",
                        subtitle: `写入 ${graphScopeName}；同名实体等已有记录可能更新，不会导入记忆条目`,
                        confirmLabel: "确认导入",
                      }))) return;
                      importM.mutate({ botId: bot, groupId: group, payload });
                    } catch {
                      notifyErr("JSON 格式不正确，请检查后重试");
                    }
                  }}
                >
                  导入
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle withIcon><PanelTitleIcon icon={Download} />导出</CardTitle>
              <CardDescription>{group == null ? "全部范围的最近记忆，图谱仅取全局" : "当前群的记忆和图谱"} 上限：记忆/实体各 200，关系/分类各 500；不是完整备份</CardDescription>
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
        </MemoryPanelContent>

        <MemoryPanelContent active={activePanel} value="preferences" role="region" aria-label="对话约束与回顾" tabIndex={-1} className="space-y-3">
          <MemoryConversationReview bot={bot} group={group} />
        </MemoryPanelContent>
      </div>
      <MemoryRecordReader
        openRecord={openRecord} isEditingEpisode={isEditingEpisode} pending={correctionM.isPending}
        correctionPreviewing={correctionPreviewing} canCorrect={canCorrect} episodeDraft={episodeDraft}
        episodeEditError={episodeEditError} editorInput={editorInput} editAction={editAction}
        recordTrigger={recordTrigger} scopeName={scopeName} group={group}
        onClose={() => setOpenRecord(null)} onCancel={cancelCorrection} onSave={() => { void previewAndCorrect(); }}
        onEdit={(value) => { setEpisodeDraft(value); setEpisodeEditError(""); }}
        onBegin={beginCorrection}
      />
      {confirmDialog}
    </div>
  );
}
function TrashLoadError({ label, error, onRetry }: { label: string; error: unknown; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-pallas-md border border-destructive/30 p-3">
      <p className="min-w-0 break-words text-xs text-destructive">
        {label}加载失败：{axiosErrorDetail(error)}
      </p>
      <Button size="sm" variant="outline" className="px-2 text-xs" onClick={onRetry}>
        重试
      </Button>
    </div>
  );
}

function MemoryPanelContent({ active, value, ...props }: ComponentProps<"section"> & {
  active: TabId;
  value: TabId;
}) {
  return active === value ? <section data-state="active" {...props} /> : null;
}

function MemoryDisclosure({ label, description, children }: {
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <details className="ai-memory-disclosure">
      <summary><span>{label}</span><ChevronDown className="size-4 text-muted-foreground" aria-hidden /></summary>
      <div className="space-y-2 px-3 pb-3">
        <p className="text-xs text-muted-foreground">{description}</p>
        {children}
      </div>
    </details>
  );
}
