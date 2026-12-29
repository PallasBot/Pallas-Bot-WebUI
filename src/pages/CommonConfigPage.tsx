import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { fetchCommonConfigSections } from "@/api/fullConsole";
import CommonConfigForm from "@/components/CommonConfigForm";
import ChromeTools, { CHROME_SEARCH_INPUT } from "@/components/ChromeTools";
import PageMasthead from "@/components/PageMasthead";
import { Card } from "@/components/ui/card";
import SegTabs from "@/components/SegTabs";
import StateBlock from "@/components/StateBlock";
import { Button } from "@/components/ui/button";
import SearchInput from "@/components/SearchInput";
import { useMemo, useState } from "react";

export default function CommonConfigPage() {
  const { sectionId } = useParams();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<"form" | "raw">("form");

  const sectionsQ = useQuery({
    queryKey: ["common-config-sections"],
    queryFn: fetchCommonConfigSections,
  });

  const filtered = useMemo(() => {
    const list = sectionsQ.data || [];
    const s = q.trim().toLowerCase();
    if (!s) return list;
    return list.filter((x) => `${x.id} ${x.title}`.toLowerCase().includes(s));
  }, [sectionsQ.data, q]);

  if (!sectionId) {
    return (
      <div className="common-config-page console-hub-page page-viewport">
        <PageMasthead title="通用配置" />
        <ChromeTools>
          <SearchInput
            className="min-w-[8rem] flex-1"
            inputClassName={CHROME_SEARCH_INPUT}
            placeholder="搜索配置…"
            aria-label="搜索配置"
            value={q}
            onValueChange={setQ}
          />
        </ChromeTools>
        <div className="page-viewport__body">
        <StateBlock loading={sectionsQ.isLoading} error={sectionsQ.error} empty={!filtered.length}>
          <div className="common-config-page__grid">
            {filtered.map((s) => (
              <Link key={s.id} to={`/common-config/${encodeURIComponent(s.id)}`} className="common-config-page__card-link">
                <Card className="common-config-page__card p-4">
                  <div className="common-config-page__card-title">{s.title}</div>
                  <div className="muted common-config-page__card-id">{s.id}</div>
                </Card>
              </Link>
            ))}
          </div>
        </StateBlock>
        </div>
      </div>
    );
  }

  return (
    <div className="common-config-page console-hub-page page-viewport">
      <PageMasthead
        responsiveActions
        title={sectionId}
        actions={
          <>
            <SegTabs
              ariaLabel="编辑模式"
              value={mode}
              onValueChange={(v) => setMode(v === "raw" ? "raw" : "form")}
              options={[
                { value: "form", label: "表单" },
                { value: "raw", label: "Raw TOML" },
              ]}
            />
            <Button type="button" variant="outline" size="sm" icon={ArrowLeft} iconMotion="back" onClick={() => navigate("/common-config")}>
              返回列表
            </Button>
          </>
        }
      />
      <div className="page-viewport__body">
        <Card className="common-config-page__card p-4">
          <CommonConfigForm sectionId={sectionId} mode={mode} savedMessage={mode === "raw" ? "原始配置已保存" : "已保存"} />
        </Card>
      </div>
    </div>
  );
}
