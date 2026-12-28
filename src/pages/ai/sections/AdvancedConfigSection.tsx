import { useState } from "react";
import { Link } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import type { AiConfigSaveStateHandler } from "@/components/ai/aiConfigSaveState";
import CommonConfigForm from "@/components/CommonConfigForm";
import LlmPanelSettings from "./LlmPanelSettings";

export default function AdvancedConfigSection({ onSaveState }: { onSaveState?: AiConfigSaveStateHandler }) {
  return (
    <>
      <LlmPanelSettings onSaveState={onSaveState} inlineSave={!onSaveState} panelId="advanced" icon={SlidersHorizontal} savedMessage="高级配置已保存" />
      <AdvancedRawEditor />
      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs">
        <Link to="/ai/diagnostics" className="console-route-link underline underline-offset-2">
          打开回复诊断（Prompt 组装与流水线）
        </Link>
        <Link to="/media" className="console-route-link underline underline-offset-2">
          打开媒体页（唱歌 / 语音 / 画画）
        </Link>
      </div>
    </>
  );
}

function AdvancedRawEditor() {
  const [opened, setOpened] = useState(false);
  return (
    <details className="mt-5 rounded-pallas-lg border border-pallas-border bg-card px-3 py-2 sm:px-4"
      onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
      <summary className="cursor-pointer select-none py-1 text-sm font-medium">原始 TOML（直接编辑 llm 段）</summary>
      <p className="mb-3 text-xs leading-5 text-muted-foreground">
        包含未在表单中展示的内部选项；保存会替换整段配置
      </p>
      {opened && <CommonConfigForm sectionId="llm" mode="raw" savedMessage="对话 TOML 已保存" inlineSave />}
    </details>
  );
}
