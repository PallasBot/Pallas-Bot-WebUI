import ConsolePagerBar from "@/components/ConsolePagerBar";
import { useConsoleLocalPager } from "@/hooks/useConsoleLocalPager";
import { slicePage } from "@/utils/paginate";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, ListChecks, Plus } from "lucide-react";
import { axiosErrorDetail } from "@/api/http";
import { fetchConversationKernelMemoryPreferences, fetchConversationKernelMidTerm, postConversationKernelMemoryPreference, postConversationKernelMemoryPreferenceDelete, postConversationKernelMidTermDelete } from "@/api/fullConsole";
import { useDraftProtection } from "@/components/DraftProtection";
import PanelTitleIcon from "@/components/PanelTitleIcon";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";
import { formatTs } from "./memoryRecordPresentation";

export default function MemoryConversationReview({ bot, group }: { bot: number; group: number | null }) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const notifyOk = (message: string) => pushConsoleToast(message, "ok");
  const notifyErr = (message: string) => pushConsoleToast(message || "操作失败", "err");
  const [prefRule, setPrefRule] = useState("");
  const [prefPolarity, setPrefPolarity] = useState<"do" | "dont" | "neutral">("dont");
  useDraftProtection(Boolean(prefRule.trim()), ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search);
  const prefsQ = useQuery({
    queryKey: ["conversation-kernel-memory-preferences", bot || null, group],
    queryFn: () =>
      fetchConversationKernelMemoryPreferences({
        botId: bot,
        groupId: group,
      }),
  });
  const midQ = useQuery({
    queryKey: ["conversation-kernel-mid-term", bot || null, group],
    queryFn: () =>
      fetchConversationKernelMidTerm({
        botId: bot,
        groupId: group,
        limit: 30,
      }),
  });

  const prefM = useMutation({
    mutationFn: postConversationKernelMemoryPreference,
    onSuccess: async () => {
      setPrefRule("");
      notifyOk("对话约束已保存");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["conversation-kernel-memory-preferences"] }),
        qc.invalidateQueries({ queryKey: ["memory-timeline"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const prefDeleteM = useMutation({
    mutationFn: ({ id }: { id: string }) => postConversationKernelMemoryPreferenceDelete({ botId: bot, id }),
    onSuccess: async () => {
      notifyOk("对话约束已删除");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["conversation-kernel-memory-preferences"] }),
        qc.invalidateQueries({ queryKey: ["memory-timeline"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const midDeleteM = useMutation({
    mutationFn: ({ userId, messageId }: { userId: number; messageId: string }) =>
      postConversationKernelMidTermDelete({ botId: bot, groupId: group, userId, messageId }),
    onSuccess: async () => {
      notifyOk("会话回顾已删除");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["conversation-kernel-mid-term"] }),
        qc.invalidateQueries({ queryKey: ["memory-timeline"] }),
      ]);
    },
    onError: (e) => notifyErr(axiosErrorDetail(e)),
  });
  const prefs = prefsQ.data?.items ?? [];
  const prefsPager = useConsoleLocalPager(prefs.length, JSON.stringify([bot, group, "preferences"]));
  const midItems = midQ.data?.items ?? [];
  const midPager = useConsoleLocalPager(midItems.length, JSON.stringify([bot, group, "conversation-review"]));
  return (
    <>
          <div className="console-panel-grid lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={ListChecks} />对话约束</CardTitle>
                <CardDescription>仅约束当前范围的回复方式</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <div className="w-full min-w-0 sm:w-28">
                    <Select
                      value={prefPolarity}
                      onValueChange={(value) => setPrefPolarity(value as "do" | "dont" | "neutral")}
                    >
                      <SelectTrigger aria-label="约束类型">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="dont">避免</SelectItem>
                        <SelectItem value="do">偏好</SelectItem>
                        <SelectItem value="neutral">注意</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Input
                    className="min-w-0 flex-1 basis-44"
                    value={prefRule}
                    onChange={(e) => setPrefRule(e.target.value)}
                    aria-label="约束内容"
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
                        polarity: prefPolarity,
                      })
                    }
                  >
                    添加约束
                  </Button>
                </div>
                <StateBlock loading={prefsQ.isLoading} error={prefsQ.error} empty={!prefs.length} emptyText="还没有对话约束">
                <div className="divide-y divide-[var(--surface-divider)] rounded-pallas-md border border-[var(--foundation-panel-edge)] text-sm">
                  {slicePage(prefs, prefsPager.page, prefsPager.pageSize).map((item) => {
                    const id = String(item.id || "");
                    const active = item.is_active !== false;
                    return (
                      <div key={id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0 break-words">
                          <span className="text-xs text-muted-foreground">
                            {item.polarity === "dont" ? "避免" : item.polarity === "do" ? "偏好" : "注意"}
                            {active ? "" : " · 已停用"}
                          </span>{" "}
                          {String(item.rule || "")}
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs"
                            disabled={prefM.isPending || !id}
                            onClick={() =>
                              prefM.mutate({
                                botId: bot,
                                groupId: group,
                                id,
                                rule: String(item.rule || ""),
                                polarity: String(item.polarity || "dont"),
                                context: String(item.context || ""),
                                isActive: !active,
                              })
                            }
                          >
                            {active ? "停用" : "启用"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-destructive"
                            aria-label={`删除约束 ${String(item.rule || "")}`}
                            disabled={prefDeleteM.isPending || !id}
                            onClick={async () => {
                              if (await confirm({
                                title: "删除对话约束",
                                subtitle: `删除约束「${String(item.rule || "")}」？`,
                                confirmLabel: "确认删除",
                              })) prefDeleteM.mutate({ id });
                            }}
                          >
                            删除
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                </StateBlock>
                {prefsPager.showPager && <ConsolePagerBar {...prefsPager} />}
          </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5 text-base"><PanelTitleIcon icon={History} />个人会话回顾</CardTitle>
                <CardDescription>按用户压缩长会话；删除后下次对话会重建；群摘要见「记忆条目」</CardDescription>
              </CardHeader>
              <CardContent>
                <StateBlock loading={midQ.isLoading} error={midQ.error}>
                  <div className="max-h-64 space-y-2 overflow-auto text-sm">
                    {slicePage(midItems, midPager.page, midPager.pageSize).map((item, idx) => {
                      const userId = Number(item.user_id || 0);
                      const messageId = String(item.message_id || "");
                      return (
                        <div
                          key={`${userId}-${String(item.created_at)}-${messageId || idx}`}
                          className="min-w-0 rounded-pallas-md border px-2 py-1.5"
                        >
                          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                            <p className="min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              用户 {userId} · 群 {String(item.group_id)} · {formatTs(Number(item.created_at))}
                            </p>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs text-destructive"
                              aria-label={`删除用户 ${userId} 的会话回顾`}
                              disabled={midDeleteM.isPending || !messageId}
                              onClick={async () => {
                                if (await confirm({
                                  title: "删除会话回顾",
                                  subtitle: `删除用户 ${userId} 的这条会话回顾？`,
                                  warnings: ["不会删除原聊天消息；后续长会话可能重新生成回顾"],
                                  confirmLabel: "确认删除",
                                })) midDeleteM.mutate({ userId, messageId });
                              }}
                            >
                              删除
                            </Button>
                          </div>
                          <p className="break-words">{String(item.summary || "")}</p>
                        </div>
                      );
                    })}
                    {!midItems.length ? (
                      <p className="text-sm text-muted-foreground">暂无会话回顾</p>
                    ) : null}
                  </div>
                </StateBlock>
                {midPager.showPager && <ConsolePagerBar {...midPager} />}
          </CardContent>
            </Card>
          </div>
      {confirmDialog}
    </>
  );
}
