import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDraftProtection, type DraftNavigation } from "@/components/DraftProtection";
import { axiosErrorDetail } from "@/api/http";
import {
  fetchCommonConfig,
  fetchCommonConfigRaw,
  putCommonConfig,
  putCommonConfigRaw,
} from "@/api/console";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import DynamicConfigPanel from "@/components/config/DynamicConfigPanel";
import PluginConfigFieldShell from "@/components/config/PluginConfigFieldShell";
import PluginConfigFormSection from "@/components/config/PluginConfigFormSection";
import {
  ConfigApplicationFeedback,
  configApplicationMessage,
} from "@/components/configApplicationFeedback";
import StateBlock from "@/components/StateBlock";
import UiButton from "@/components/ui/UiButton";
import { NativeTextarea } from "@/components/ui/textarea";
import { aiDialoguePanelFromSearch } from "@/config/aiConfigSections";
import ArknightsKnowledgeForm from "@/pages/ai/sections/ArknightsKnowledgeForm";
import DialogueStrategyForm from "@/pages/ai/sections/DialogueStrategyForm";
import { collectFieldValues, fieldValuesFromConfig } from "@/utils/pluginConfigFieldModel";
import { pushConsoleToast } from "@/utils/consoleToast";
import { useConsoleConfirm } from "@/hooks/useConsoleConfirm";

export default function CommonConfigForm({
  sectionId,
  mode = "form",
  savedMessage = "配置已保存",
  inlineSave = true,
  onSaveState,
  navigationPanel,
  fieldsCard = false,
}: {
  sectionId: string;
  mode?: "form" | "raw";
  savedMessage?: string;
  /** false 时隐藏面板内保存按钮（改由顶栏触发） */
  inlineSave?: boolean;
  onSaveState?: AiConfigSaveStateHandler;
  navigationPanel?: string;
  fieldsCard?: boolean;
}) {
  const qc = useQueryClient();
  const { confirm, confirmDialog } = useConsoleConfirm();
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [formBaseline, setFormBaseline] = useState("");
  const [formReady, setFormReady] = useState(false);
  const [raw, setRaw] = useState("");
  const [rawBaseline, setRawBaseline] = useState("");
  const [rawReady, setRawReady] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    message: string;
    failed: boolean;
    sectionId: string;
    source: "form" | "raw";
    snapshot: string;
    sourceData: unknown;
  } | null>(null);
  const [saveError, setSaveError] = useState<{
    message: string;
    sectionId: string;
    sourceData: unknown;
  } | null>(null);
  const fieldValuesRef = useRef(fieldValues);
  fieldValuesRef.current = fieldValues;
  const rawRef = useRef(raw);
  rawRef.current = raw;
  const formBaselineRef = useRef(formBaseline);
  formBaselineRef.current = formBaseline;
  const rawBaselineRef = useRef(rawBaseline);
  rawBaselineRef.current = rawBaseline;
  const formSectionRef = useRef("");
  const rawSectionRef = useRef("");

  const cfgQ = useQuery({
    queryKey: ["common-config", sectionId],
    queryFn: () => fetchCommonConfig(sectionId),
  });
  const rawQ = useQuery({
    queryKey: ["common-config-raw", sectionId],
    queryFn: () => fetchCommonConfigRaw(sectionId),
    enabled: mode === "raw",
  });

  useEffect(() => {
    if (!cfgQ.data?.fields) return;
    const next = fieldValuesFromConfig(cfgQ.data.fields);
    const nextBaseline = JSON.stringify(next);
    if (
      saveFeedback?.sectionId === sectionId
      && saveFeedback.source === "form"
      && cfgQ.data !== saveFeedback.sourceData
      && nextBaseline !== saveFeedback.snapshot
    ) {
      setSaveFeedback(null);
    }
    if (
      mode === "form" && saveError?.sectionId === sectionId
      && cfgQ.data !== saveError.sourceData
      && nextBaseline === JSON.stringify(fieldValuesRef.current)
    ) {
      setSaveError(null);
    }
    const sectionChanged = formSectionRef.current !== sectionId;
    if (sectionChanged || !formReady || JSON.stringify(fieldValuesRef.current) === formBaselineRef.current) {
      formSectionRef.current = sectionId;
      fieldValuesRef.current = next;
      formBaselineRef.current = nextBaseline;
      setFieldValues(next);
      setFormBaseline(nextBaseline);
      setFormReady(true);
    }
  }, [cfgQ.data, formReady, saveError, saveFeedback, sectionId, mode]);

  useEffect(() => {
    if (rawQ.data == null) return;
    if (
      saveFeedback?.sectionId === sectionId
      && saveFeedback.source === "raw"
      && rawQ.data !== saveFeedback.sourceData
      && rawQ.data !== saveFeedback.snapshot
    ) {
      setSaveFeedback(null);
    }
    if (
      mode === "raw" && saveError?.sectionId === sectionId
      && rawQ.data !== saveError.sourceData
      && rawQ.data === rawRef.current
    ) {
      setSaveError(null);
    }
    const sectionChanged = rawSectionRef.current !== sectionId;
    if (sectionChanged || !rawReady || rawRef.current === rawBaselineRef.current) {
      rawSectionRef.current = sectionId;
      rawRef.current = rawQ.data;
      rawBaselineRef.current = rawQ.data;
      setRaw(rawQ.data);
      setRawBaseline(rawQ.data);
      setRawReady(true);
    }
  }, [rawQ.data, rawReady, saveError, saveFeedback, sectionId, mode]);

  useEffect(() => {
    setSaveFeedback(null);
    setSaveError(null);
  }, [sectionId]);

  const shouldBlockNavigation = useCallback(
    ({ currentLocation, nextLocation }: DraftNavigation) => {
      if (currentLocation.pathname !== nextLocation.pathname) return true;
      if (currentLocation.pathname !== "/ai/config/dialogue") return false;
      const currentPanel = aiDialoguePanelFromSearch(currentLocation.search);
      const nextPanel = aiDialoguePanelFromSearch(nextLocation.search);
      const isEditorPanel = (panel: string) => sectionId === "llm"
        ? panel === "form" || panel === "raw"
        : panel === navigationPanel;
      return isEditorPanel(currentPanel) && !isEditorPanel(nextPanel);
    },
    [sectionId, navigationPanel],
  );

  const saveForm = useMutation({
    mutationFn: (snapshot: Record<string, string>) => {
      const allFields = cfgQ.data?.fields || [];
      const baseline = JSON.parse(formBaselineRef.current || "{}") as Record<string, string>;
      const fields = sectionId === "llm" || sectionId === "message_scrub"
        ? allFields.filter((field) => snapshot[field.name] !== baseline[field.name])
        : allFields;
      return putCommonConfig(sectionId, collectFieldValues(fields, snapshot));
    },
    onMutate: () => {
      setSaveFeedback(null);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      const feedback = configApplicationMessage(response, savedMessage);
      const snapshotText = JSON.stringify(snapshot);
      const currentDraftSaved = JSON.stringify(fieldValuesRef.current) === snapshotText;
      if (currentDraftSaved && feedback.persistent) {
        setSaveFeedback({
          ...feedback,
          sectionId,
          source: "form",
          snapshot: snapshotText,
          sourceData: cfgQ.data,
        });
      }
      pushConsoleToast(
        currentDraftSaved ? feedback.message : `${feedback.message}；之后的修改尚未保存`,
        feedback.failed ? "err" : "ok",
      );
      const nextBaseline = JSON.stringify(snapshot);
      formBaselineRef.current = nextBaseline;
      setFormBaseline(nextBaseline);
      await qc.invalidateQueries({ queryKey: ["common-config", sectionId] });
      if (sectionId === "message_scrub") await qc.invalidateQueries({ queryKey: ["plugin-config", "pb_core"] });
      await qc.invalidateQueries({ queryKey: ["common-config-raw", sectionId] });
    },
    onError: (e) => {
      const detail = axiosErrorDetail(e) || "保存失败";
      setSaveError({ message: `${detail}；草稿仍保留`, sectionId, sourceData: cfgQ.data });
      pushConsoleToast(detail, "err");
    },
  });

  const saveRaw = useMutation({
    mutationFn: async (snapshot: string) => {
      if (sectionId === "llm") {
        const current = await fetchCommonConfigRaw(sectionId);
        if (current !== rawBaselineRef.current) {
          throw new Error("配置已在其他表单修改，请复制草稿后重新读取 TOML");
        }
      }
      return putCommonConfigRaw(sectionId, snapshot);
    },
    onMutate: () => {
      setSaveFeedback(null);
      setSaveError(null);
    },
    onSuccess: async (response, snapshot) => {
      const feedback = configApplicationMessage(response, savedMessage);
      const currentDraftSaved = rawRef.current === snapshot;
      if (currentDraftSaved && feedback.persistent) {
        setSaveFeedback({
          ...feedback,
          sectionId,
          source: "raw",
          snapshot,
          sourceData: rawQ.data,
        });
      }
      pushConsoleToast(
        currentDraftSaved ? feedback.message : `${feedback.message}；之后的修改尚未保存`,
        feedback.failed ? "err" : "ok",
      );
      rawBaselineRef.current = snapshot;
      setRawBaseline(snapshot);
      await qc.invalidateQueries({ queryKey: ["common-config", sectionId] });
      await qc.invalidateQueries({ queryKey: ["common-config-raw", sectionId] });
    },
    onError: (e) => {
      const detail = axiosErrorDetail(e) || (e instanceof Error && e.message.startsWith("配置已在其他表单修改") ? e.message : "保存失败");
      setSaveError({ message: `${detail}；草稿仍保留`, sectionId, sourceData: rawQ.data });
      pushConsoleToast(detail, "err");
    },
  });

  const saving = saveForm.isPending || saveRaw.isPending;
  const formDirty = formReady && JSON.stringify(fieldValues) !== formBaseline;
  const rawDirty = rawReady && raw !== rawBaseline;
  const dirty = formDirty || rawDirty;
  const modeDirty = mode === "raw" ? rawDirty : formDirty;
  useDraftProtection(dirty, shouldBlockNavigation);
  const fields = cfgQ.data?.fields || [];
  const apiFieldGroups = cfgQ.data?.field_groups;

  function setFieldValue(name: string, value: string) {
    setSaveFeedback(null);
    setSaveError(null);
    setFieldValues((prev) => ({ ...prev, [name]: value }));
  }

  function setRawValue(value: string) {
    setSaveFeedback(null);
    setSaveError(null);
    setRaw(value);
  }

  const saveFormRef = useRef(saveForm);
  const saveRawRef = useRef(saveRaw);
  saveFormRef.current = saveForm;
  saveRawRef.current = saveRaw;

  const save = useCallback(() => {
    if (mode === "raw") void saveRawRef.current.mutateAsync(rawRef.current).catch(() => undefined);
    else void saveFormRef.current.mutateAsync({ ...fieldValuesRef.current }).catch(() => undefined);
  }, [mode]);

  useEffect(() => {
    if (!onSaveState) return;
    onSaveState({ dirty: modeDirty, saving, save });
  }, [onSaveState, modeDirty, saving, save]);

  useEffect(() => {
    if (!onSaveState) return;
    return () => onSaveState(null);
  }, [onSaveState]);

  if (sectionId === "message_scrub" && isAxiosError(cfgQ.error) && cfgQ.error.response?.status === 404) {
    return <p role="alert" className="text-sm [overflow-wrap:anywhere]">
      消息审查配置不可用，请检查 PALLAS_MESSAGE_SCRUB_ENABLED；关闭时三层词表和在线审查均不生效
    </p>;
  }

  return (
    <div className="space-y-3">
      {mode === "form" ? (
        <StateBlock loading={cfgQ.isLoading} error={cfgQ.error} empty={!fields.length} emptyText="本区没有可编辑的设置">
          {saveFeedback?.sectionId === sectionId ? (
            <ConfigApplicationFeedback message={saveFeedback.message} failed={saveFeedback.failed} />
          ) : null}
          {saveError?.sectionId === sectionId ? (
            <ConfigApplicationFeedback message={saveError.message} failed />
          ) : null}
          {sectionId === "llm" ? (
            <DialogueStrategyForm fields={fields} fieldValues={fieldValues} onFieldChange={setFieldValue} llmUi={cfgQ.data?.llm_ui ?? undefined} />
          ) : sectionId === "arknights_kb" ? (
            <ArknightsKnowledgeForm fieldsCard={fieldsCard} fields={fields} fieldValues={fieldValues} onFieldChange={setFieldValue} />
          ) : apiFieldGroups?.length ? (
            <DynamicConfigPanel
              fields={fields}
              fieldGroups={apiFieldGroups}
              fieldValues={fieldValues}
              onFieldChange={setFieldValue}
            />
          ) : (
            <PluginConfigFormSection subtitle={`共 ${fields.length} 项设置，保存后会显示是否需要重启`}>
              {fields.map((f) => (
                <PluginConfigFieldShell
                  key={f.name}
                  field={f}
                  modelValue={fieldValues[f.name] ?? ""}
                  onValueChange={(v) => setFieldValue(f.name, v)}
                />
              ))}
            </PluginConfigFormSection>
          )}
          {inlineSave ? (
            <div className="mt-4">
              {modeDirty && !saving && <span className="muted text-sm">未保存</span>}
              <UiButton variant="primary" size="sm" disabled={saving || !modeDirty} onClick={save}>
                {saving ? "保存中…" : "保存"}
              </UiButton>
            </div>
          ) : null}
        </StateBlock>
      ) : (
        <StateBlock loading={rawQ.isLoading} error={rawQ.error}>
          {saveFeedback?.sectionId === sectionId ? (
            <ConfigApplicationFeedback message={saveFeedback.message} failed={saveFeedback.failed} />
          ) : null}
          {saveError?.sectionId === sectionId ? (
            <ConfigApplicationFeedback message={saveError.message} failed />
          ) : null}
          {sectionId === "llm" && rawDirty && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>保存会提交整个 llm 段，修改期间请勿同时保存其他表单</span>
              <UiButton variant="outline" size="sm" disabled={saving || rawQ.isFetching}
                onClick={() => void confirm({
                  title: "重新读取 TOML",
                  subtitle: "将丢弃原始配置的未保存草稿；如有需要请先复制草稿",
                  confirmLabel: "重新读取",
                }).then(async (accepted) => {
                  if (!accepted) return;
                  const result = await rawQ.refetch();
                  if (!result.isSuccess || result.data == null) return;
                  rawRef.current = result.data;
                  rawBaselineRef.current = result.data;
                  setRaw(result.data);
                  setRawBaseline(result.data);
                  setSaveError(null);
                  setSaveFeedback(null);
                })}>重新读取</UiButton>
            </div>
          )}
          <div className="plugin-config-page__raw-toml-wrap">
            <NativeTextarea
                autoComplete="off"
              className="inp textarea plugin-config-page__raw-toml min-h-[22rem] w-full font-mono text-xs leading-relaxed"
              value={raw}
              onChange={(e) => setRawValue(e.target.value)}
              spellCheck={false}
            />
          </div>
          {inlineSave ? (
            <div className="mt-3">
              {modeDirty && !saving && <span className="muted text-sm">未保存</span>}
              <UiButton variant="primary" size="sm" disabled={saving || !modeDirty} onClick={save}>
                {saving ? "保存中…" : "保存 TOML"}
              </UiButton>
            </div>
          ) : null}
        </StateBlock>
      )}
      {confirmDialog}
    </div>
  );
}
