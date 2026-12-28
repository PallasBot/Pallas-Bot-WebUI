import { useEffect, useId, useMemo, useRef, useState } from "react";
import { axiosErrorDetail } from "@/api/http";
import { putBotConfig } from "@/api/fullConsole";
import ConfigFieldHelp from "@/components/config/ConfigFieldHelp";
import ConfigSectionHeading from "@/components/config/ConfigSectionHeading";
import SegTabs from "@/components/SegTabs";
import { TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import IdChipsInput from "@/components/config/IdChipsInput";
import SettingsFormField from "@/components/config/SettingsFormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Save, Undo2 } from "lucide-react";
import type { AccountPersonaAxis, AccountPersonaProfile, BotConfigPublic, PluginRow } from "@/api/pallasTypes";
import { readManualAccountPersonaProfile } from "@/api/pallasTypes";
import { cn } from "@/lib/utils";
import {
  ACCOUNT_PERSONA_AXES,
  accountPersonaPayload,
  manualAccountPersonaProfile,
  updateAccountPersonaAxis,
} from "@/utils/accountPersonaProfile";
import QQAccountAvatar from "@/components/QQAccountAvatar";
import { pluginPickListFromRows } from "@/utils/pluginDisplay";
import {
  readPersonaDisposition,
  type PersonaDispositionDraft,
} from "@/utils/personaDisposition";

const BOT_CONFIG_TABS = [
  { value: "basic", label: "基础与权限" },
  { value: "persona", label: "账号人格" },
  { value: "plugins", label: "插件" },
] as const;

const ACCOUNT_PERSONA_AXIS_META: Array<{
  axis: AccountPersonaAxis;
  label: string;
  low: string;
  high: string;
}> = [
  { axis: "energy", label: "活力", low: "安静", high: "活跃" },
  { axis: "warmth", label: "亲和", low: "疏离", high: "亲近" },
  { axis: "mischief", label: "调皮", low: "正经", high: "爱逗" },
  { axis: "restraint", label: "克制", low: "随性", high: "收敛" },
];

type Draft = {
  security: boolean;
  auto_accept_friend: boolean;
  auto_accept_group: boolean;
  community_roster_show_qq: boolean;
  disabled_plugins: string[];
  admins: number[];
  accountProfile: AccountPersonaProfile | null;
  accountProfileManual: boolean;
  accountProfileEdited: boolean;
  initialAccountProfileManual: boolean;
  /** 后端已返回的自动/兼容派生值；原先手动时需保存后回读。 */
  automaticAccountProfile: AccountPersonaProfile | null;
  disposition: PersonaDispositionDraft;
  originalDisposition: PersonaDispositionDraft;
};

type Props = {
  account: number | null;
  isInit: boolean;
  focusAdmins?: boolean;
  botNickname?: string;
  initialConfig?: BotConfigPublic | null;
  plugins: PluginRow[];
  onClose: () => void;
  onSaved: () => void;
};

function defaultDraft(): Draft {
  return {
    security: false,
    auto_accept_friend: false,
    auto_accept_group: false,
    community_roster_show_qq: true,
    disabled_plugins: [],
    admins: [],
    accountProfile: null,
    accountProfileManual: false,
    accountProfileEdited: false,
    initialAccountProfileManual: false,
    automaticAccountProfile: null,
    disposition: readPersonaDisposition(null),
    originalDisposition: readPersonaDisposition(null),
  };
}

function draftFromConfig(c: BotConfigPublic): Draft {
  const manualProfile = readManualAccountPersonaProfile(c.persona ?? null);
  const automaticProfile = c.account_profile_effective?.source !== "manual" ? c.account_profile_effective ?? null : null;
  const accountProfile = manualProfile ?? automaticProfile;
  return {
    security: c.security,
    auto_accept_friend: c.auto_accept_friend,
    auto_accept_group: c.auto_accept_group,
    community_roster_show_qq: c.community_roster_show_qq !== false,
    disabled_plugins: [...(c.disabled_plugins ?? [])],
    admins: [...(c.admins ?? [])],
    accountProfile,
    accountProfileManual: manualProfile != null,
    accountProfileEdited: false,
    initialAccountProfileManual: manualProfile != null,
    automaticAccountProfile: automaticProfile,
    disposition: readPersonaDisposition(c.persona ?? null),
    originalDisposition: readPersonaDisposition(c.persona ?? null),
  };
}

function BoolSwitchField({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  const labelId = useId();
  return (
    <div className="form-bool-switch-field">
      <div className="form-bool-switch-field__row">
        <span className="form-bool-switch-field__label" id={labelId}>
          <span className="form-bool-switch-field__label-text">{label}</span>
        </span>
        <div className="bot-config-dialog__switch-controls">
          {hint ? <ConfigFieldHelp title={label} description={hint} /> : null}
          <Switch
            checked={checked}
            onCheckedChange={onChange}
            aria-labelledby={labelId}
          />
        </div>
      </div>
    </div>
  );
}

function focusAdminSection(section: HTMLDivElement | null) {
  section?.focus();
}

/** 数据库实例 Bot 配置：头像头栏 + hub 风格 divider 分段。 */
export default function BotConfigModal({
  account,
  isInit,
  focusAdmins,
  botNickname,
  initialConfig,
  plugins,
  onClose,
  onSaved,
}: Props) {
  const open = account != null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveErr, setSaveErr] = useState("");
  const [tab, setTab] = useState("basic");
  const scrollRef = useRef<HTMLDivElement>(null);

  const pluginPickList = useMemo(() => pluginPickListFromRows(plugins), [plugins]);
  const displayName = botNickname?.trim() || "BOT";
  const qq = account != null ? String(account) : "";

  useEffect(() => {
    if (!open) {
      setDraft(null);
      setTab("basic");
      setSaveErr("");
      return;
    }
    if (isInit) setDraft(defaultDraft());
    else if (initialConfig) setDraft(draftFromConfig(initialConfig));
    else setDraft(defaultDraft());
    setSaveErr("");
  }, [open, isInit, initialConfig, account]);

  function changeTab(next: string) {
    setTab(next);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }

  function setDraftBool(
    field: "security" | "auto_accept_friend" | "auto_accept_group" | "community_roster_show_qq",
    value: boolean,
  ) {
    setDraft((prev) => (prev ? { ...prev, [field]: value } : prev));
  }

  function togglePluginDisabled(name: string, checked: boolean) {
    setDraft((prev) => {
      if (!prev) return prev;
      const set = new Set(prev.disabled_plugins);
      if (checked) set.add(name);
      else set.delete(name);
      return { ...prev, disabled_plugins: [...set].sort((a, b) => a.localeCompare(b)) };
    });
  }

  function beginManualProfile() {
    setDraft((prev) => prev ? {
      ...prev,
      accountProfile: manualAccountPersonaProfile(prev.accountProfile),
      accountProfileManual: true,
      accountProfileEdited: true,
    } : prev);
  }

  function setAccountPersonaAxis(axis: AccountPersonaAxis, value: number) {
    setDraft((prev) => {
      if (!prev?.accountProfileManual || !prev.accountProfile) return prev;
      return {
        ...prev,
        accountProfile: updateAccountPersonaAxis(prev.accountProfile, axis, value),
        accountProfileEdited: true,
      };
    });
  }

  function clearAccountProfile() {
    setDraft((prev) => prev ? {
      ...prev,
      accountProfile: prev.automaticAccountProfile,
      accountProfileManual: false,
      accountProfileEdited: prev.initialAccountProfileManual,
    } : prev);
  }

  function setDisposition(field: keyof PersonaDispositionDraft, value: string) {
    setDraft((prev) => (prev ? { ...prev, disposition: { ...prev.disposition, [field]: value } } : prev));
  }

  async function saveBotConfig() {
    if (account == null || !draft || saveBusy) return;
    if (isInit && !draft.admins.length) {
      changeTab("basic");
      setSaveErr("请至少添加一名号主 QQ");
      return;
    }
    setSaveBusy(true);
    setSaveErr("");
    try {
      const { accountProfile, accountProfileManual, accountProfileEdited, initialAccountProfileManual, automaticAccountProfile, disposition, originalDisposition, ...rest } = draft;
      const body: Parameters<typeof putBotConfig>[1] = { ...rest };
      const persona = accountPersonaPayload(accountProfile, accountProfileManual, accountProfileEdited, disposition, originalDisposition);
      if (Object.keys(persona).length) body.persona = persona;
      await putBotConfig(account, body);
      onSaved();
      onClose();
    } catch (e) {
      setSaveErr(axiosErrorDetail(e));
    } finally {
      setSaveBusy(false);
    }
  }

  function requestClose() {
    if (saveBusy) return;
    onClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <DialogContent
        className="bot-config-dialog flex h-[min(680px,calc(100dvh-32px))] max-h-[calc(100dvh-32px)] gap-0 overflow-hidden bg-card p-0"
        onEscapeKeyDown={(e) => {
          if (saveBusy) e.preventDefault();
        }}
        onPointerDownOutside={(e) => {
          if (saveBusy) e.preventDefault();
        }}
      >
        <DialogHeader className="bot-config-dialog__head shrink-0 border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)] text-left">
          <div className="protocol-account-config-dialog__identity-main pr-6">
            {qq ? (
              <QQAccountAvatar
                account={qq}
                alt=""
                width={44}
                height={44}
                className="protocol-account-config-dialog__avatar"
              />
            ) : null}
            <div className="plugin-config-dialog__head-text min-w-0 flex-1 space-y-1 text-left">
              <DialogTitle className="text-left">
                {displayName}
              </DialogTitle>
              <p className="protocol-account-config-dialog__sub muted">
                QQ <span className="protocol-account-config-dialog__qq">{qq || "—"}</span>
                {isInit ? " · 初始化配置" : " · 数据库实例"}
              </p>
              <DialogDescription className="sr-only">
                {isInit
                  ? "首次写入数据库配置；请至少添加一名号主 QQ"
                  : "编辑 Bot 数据库配置"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <SegTabs
          value={tab}
          onValueChange={changeTab}
          options={BOT_CONFIG_TABS}
          ariaLabel="Bot 配置分区"
          fullOnNarrow
          tone="accent"
          size="toolbar"
          disabled={saveBusy}
          className="min-h-0 min-w-0 flex flex-1 flex-col gap-0"
          listFrameClassName="bot-config-dialog__tab-frame shrink-0 border-b border-[color-mix(in_srgb,var(--border)_70%,transparent)]"
        >
          {saveErr ? <div className="bot-config-dialog__error shrink-0"><p role="alert" className="alert alert--err mb-0">{saveErr}</p></div> : null}
          <div ref={scrollRef} className="bot-config-dialog__bd min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            {draft ? <>
            <TabsContent value="basic" className="bot-config-dialog__panel mt-0">
              {isInit ? (
                <p className="bot-config-dialog__init-note muted">
                  首次写入数据库配置，至少添加一名号主 QQ
                </p>
              ) : null}

              <div className="bot-config-dialog__block">
                <ConfigSectionHeading title="行为与安全" />
                <div className="bot-config-edit__grid bot-config-edit__grid--pair bot-config-edit__grid--switches">
                  <BoolSwitchField
                    label="复读发送失败后屏蔽"
                    hint="普通复读消息发送动作失败时，将相关候选词与回复词加入屏蔽库；风控限发、媒体下载失败等情况另行处理"
                    checked={draft.security}
                    onChange={(v) => setDraftBool("security", v)}
                  />
                  <BoolSwitchField
                    label="自动同意好友"
                    hint="自动通过好友申请"
                    checked={draft.auto_accept_friend}
                    onChange={(v) => setDraftBool("auto_accept_friend", v)}
                  />
                  <BoolSwitchField
                    label="自动同意入群"
                    hint="自动通过入群邀请；本 Bot 管理员发出的邀请不受此开关限制"
                    checked={draft.auto_accept_group}
                    onChange={(v) => setDraftBool("auto_accept_group", v)}
                  />
                  <BoolSwitchField
                    label="社区名册公开"
                    hint="社区全局名册公开时，允许公开该账号；关闭后该账号不进入公开名册"
                    checked={draft.community_roster_show_qq}
                    onChange={(v) => setDraftBool("community_roster_show_qq", v)}
                  />
                </div>
              </div>

              <div
                className="bot-config-dialog__block"
                role="group"
                aria-label="管理员 QQ"
                tabIndex={-1}
                ref={focusAdmins ? focusAdminSection : undefined}
              >
                <ConfigSectionHeading title="权限" />
                <div className="bot-config-dialog__section-body">
                  <SettingsFormField
                    label="管理员 QQ"
                    hint="初始化时至少添加一名号主"
                  >
                    <IdChipsInput
                      value={draft.admins}
                      onChange={(admins) => setDraft({ ...draft, admins })}
                      placeholder="QQ 号"
                      emptyText="尚未添加管理员"
                    />
                  </SettingsFormField>
                </div>
              </div>

            </TabsContent>
            <TabsContent value="persona" className="bot-config-dialog__panel mt-0">
              <div className="bot-config-dialog__block">
                <ConfigSectionHeading title="牛牛稳定气质" />
                <div className="bot-config-dialog__section-body">
                  <SettingsFormField
                    label="四轴气质"
                    hint="影响复读候选权重，并作为 AI 未配置处事风格时的默认倾向；手动最多设置两个非零轴，恢复自动后按账号派生"
                  >
                    <div className="bot-config-dialog__persona-mode">
                      <Badge variant="outline">{draft.accountProfileManual ? "手动" : draft.accountProfile?.source === "legacy_migrated" ? "兼容派生" : "自动派生"}</Badge>
                      {draft.accountProfileManual ? (
                        <Button type="button" variant="outline" size="sm" icon={Undo2} iconMotion="undo" onClick={clearAccountProfile}>
                          恢复自动
                        </Button>
                      ) : (
                        <Button type="button" variant="outline" size="sm" onClick={beginManualProfile}>手动调整</Button>
                      )}
                    </div>
                    {draft.accountProfile ? <>
                    {!draft.accountProfileManual ? <p className="text-xs text-muted-foreground">手动调整将保留最明显的两项倾向</p> : <p className="text-xs text-muted-foreground">最多两个非零轴，归零后可调整其他轴</p>}
                    <div className="bot-config-persona-axes" role="group" aria-label="账号稳定气质四轴">
                      {ACCOUNT_PERSONA_AXIS_META.map((meta) => {
                        const inputId = `account-profile-${account}-${meta.axis}`;
                        const profile = draft.accountProfile!;
                        const activeCount = ACCOUNT_PERSONA_AXES.filter(
                          (axis) => profile[axis] !== 0,
                        ).length;
                        const locked = !draft.accountProfileManual || (profile[meta.axis] === 0 && activeCount >= 2);
                        return (
                          <div key={meta.axis} className="bot-config-persona-axis">
                            <div className="bot-config-persona-axis__head">
                              <label htmlFor={inputId}>{meta.label}</label>
                              <output htmlFor={inputId}>{profile[meta.axis].toFixed(draft.accountProfileManual ? 1 : 3)}</output>
                            </div>
                            <input
                              id={inputId}
                              type="range"
                              min="-1"
                              max="1"
                              step={draft.accountProfileManual ? 0.1 : 0.001}
                              value={profile[meta.axis]}
                              disabled={locked}
                              aria-describedby={`${inputId}-ends`}
                              onChange={(event) => setAccountPersonaAxis(meta.axis, Number(event.target.value))}
                            />
                            <div id={`${inputId}-ends`} className="bot-config-persona-axis__ends">
                              <span>{meta.low} -1</span>
                              <span>{meta.high} 1</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    </> : <p className="text-xs text-muted-foreground" role="status">保存后由 Bot 派生并回读气质</p>}
                  </SettingsFormField>
                </div>
              </div>

              <div className="bot-config-dialog__block">
                <ConfigSectionHeading title="账号处事风格" />
                <div className="bot-config-dialog__section-body">
                  <div className="bot-config-edit__grid bot-config-edit__grid--pair">
                    <SettingsFormField
                      label="处事方式"
                      hint="遇到提问、吐槽或求助时通常怎么接住和判断"
                    >
                      <Input
                        value={draft.disposition.approach}
                        onChange={(event) => setDisposition("approach", event.target.value)}
                        placeholder="例如：先接住再判断"
                        aria-label="处事方式"
                      />
                    </SettingsFormField>
                    <SettingsFormField
                      label="主动程度"
                      hint="何时主动补问、追进度或提醒；留空自然判断"
                    >
                      <Input
                        value={draft.disposition.initiative}
                        onChange={(event) => setDisposition("initiative", event.target.value)}
                        placeholder="例如：有明确线索再追问"
                        aria-label="主动程度"
                      />
                    </SettingsFormField>
                    <SettingsFormField
                      label="分歧处理"
                      hint="遇到不同意见时的表达方式，不填则不额外限制"
                    >
                      <Input
                        value={draft.disposition.conflict}
                        onChange={(event) => setDisposition("conflict", event.target.value)}
                        placeholder="例如：讲理由，不抢结论"
                        aria-label="分歧处理"
                      />
                    </SettingsFormField>
                  </div>
                  <div className="bot-config-edit__grid bot-config-edit__grid--pair">
                    <SettingsFormField label="偏好" hint="一行一项，最多保留 4 项">
                      <Textarea
                        className="min-h-[84px]"
                        value={draft.disposition.do}
                        onChange={(event) => setDisposition("do", event.target.value)}
                        placeholder={"例如：\n说重点\n留接话口"}
                        aria-label="处事偏好"
                      />
                    </SettingsFormField>
                    <SettingsFormField label="避免" hint="一行一项，最多保留 4 项">
                      <Textarea
                        className="min-h-[84px]"
                        value={draft.disposition.dont}
                        onChange={(event) => setDisposition("dont", event.target.value)}
                        placeholder={"例如：\n讲大道理\n替人下结论"}
                        aria-label="处事避免项"
                      />
                    </SettingsFormField>
                  </div>

                </div>
              </div>

            </TabsContent>
            <TabsContent value="plugins" className="bot-config-dialog__panel mt-0">
              <div className="bot-config-dialog__block">
                <ConfigSectionHeading title="插件" />
                <div className="bot-config-dialog__section-body">
                  <SettingsFormField
                    label="禁用插件"
                    hint="勾选后该插件对此账号禁用"
                  >
                    {!pluginPickList.length ? (
                      <p className="bot-config-edit__empty muted">无插件清单，无法勾选禁用项</p>
                    ) : (
                      <div className="plugin-check-grid plugin-check-grid--bot-modal">
                        {pluginPickList.map((p) => (
                          <label
                            key={`mod-pl-${account}-${p.name}`}
                            className={cn(
                              "plugin-check-grid__item",
                              draft.disabled_plugins.includes(p.name) && "plugin-check-grid__item--on",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={draft.disabled_plugins.includes(p.name)}
                              onChange={(e) => togglePluginDisabled(p.name, e.target.checked)}
                            />
                            <span>{p.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </SettingsFormField>
                </div>
              </div>
            </TabsContent>
            </> : null}
          </div>
        </SegTabs>

        <DialogFooter className="bot-config-dialog__foot shrink-0 border-t border-[color-mix(in_srgb,var(--border)_70%,transparent)] flex-row justify-end">
          <Button
            type="button"
            size="sm"
            icon={Save}
            iconMotion="scale"
            disabled={saveBusy}
            onClick={() => void saveBotConfig()}
          >
            {saveBusy ? "保存中…" : isInit ? "初始化" : "保存"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
