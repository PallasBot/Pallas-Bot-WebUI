import { useId } from "react";
import { AudioLines, Check, ChevronDown, ImageIcon, Pencil, Plus, Trash2, Type, Video } from "lucide-react";
import type { LlmProviderCapability, LlmProviderPricingRule, LlmProviderRow } from "@/api/console";
import { AiModelSelect } from "@/components/ai/AiConfigField";
import AiSearchInput from "@/components/ai/AiSearchInput";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AI_TOKEN_METRIC_LABELS } from "@/config/aiConstants";
import { LLM_PROVIDER_CAPABILITIES, LLM_PROVIDER_CAPABILITIES_EDITABLE, providerEfforts } from "@/config/llmProviderPresets";
import { normalizeDrawCostCurrency } from "@/utils/drawGateways";
import { modelDiscoveryOptionsForProvider, providerCommonModels } from "@/utils/llmProviderModels";
import { DailyRangesEditor, formatPricingRuleSummary, ModelPriceField, parseModelPrice, rangesOf } from "./ProviderModelPricing";

export default function ProviderModelLibrary({
  draft, costCurrency, pricingCurrencySupported, librarySearch, setLibrarySearch, models, modelsBusy, declaredInputs, discoveryHint,
  registeredModelDraft, onDiscover, registerProviderModel, setDefaultModel, setRegisteredModelCapability,
  setRegisteredModelEffort, setRegisteredModelCurrency, addPricingRule, setPricingRuleKind, setPricingRuleValue, setPricingRuleRanges,
  removePricingRule, removeRegisteredProviderModel,
}: {
  draft: LlmProviderRow;
  costCurrency?: string;
  pricingCurrencySupported: boolean;
  librarySearch: string;
  setLibrarySearch: (value: string) => void;
  models: string[];
  modelsBusy: boolean;
  declaredInputs: Record<string, LlmProviderCapability[]>;
  discoveryHint: string;
  registeredModelDraft: string;
  onDiscover: () => void;
  registerProviderModel: (value: string) => void;
  setDefaultModel: (name: string) => void;
  setRegisteredModelCapability: (name: string, cap: LlmProviderCapability) => void;
  setRegisteredModelEffort: (name: string, value: string, compatibility?: boolean) => void;
  setRegisteredModelCurrency: (name: string, value: string) => void;
  addPricingRule: (name: string, kind: LlmProviderPricingRule["kind"]) => void;
  setPricingRuleKind: (name: string, ruleId: string, kind: LlmProviderPricingRule["kind"]) => void;
  setPricingRuleValue: (name: string, ruleId: string, field: "price_in" | "price_out" | "cache_price_in" | "cache_price_out" | "price_per_request" | "priority" | "input_tokens_min" | "input_tokens_max", value: number) => void;
  setPricingRuleRanges: (name: string, ruleId: string, ranges: [string, string][]) => void;
  removePricingRule: (name: string, ruleId: string) => void;
  removeRegisteredProviderModel: (name: string) => void;
}) {
  const formPriceHintId = useId();
  const visibleLibraryModels = (draft.models || []).filter((model) =>
    model.name.toLowerCase().includes(librarySearch.trim().toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="flex min-w-0 items-center gap-2">
        <h3 className="font-semibold">已注册模型</h3>
        <Badge variant="outline" size="compact" className="tabular-nums">{draft.models?.length ?? 0}</Badge>
      </div>
      <div className="llm-model-library__toolbar">
        <AiSearchInput className="w-full" aria-label="搜索已注册模型" placeholder="搜索已注册模型"
          value={librarySearch} onValueChange={setLibrarySearch} />
        <div className="llm-model-library__discovery">
          <AiModelSelect value={registeredModelDraft}
            options={modelDiscoveryOptionsForProvider(draft.id, [draft], { [draft.id]: models })}
            presetOptions={providerCommonModels(draft.id, [draft])}
            isFetching={modelsBusy} onDiscover={onDiscover}
            placeholder="选择或输入模型名以添加" onValueChange={registerProviderModel} />
          {modelsBusy ? (
            <p role="status" className="llm-model-library__discovery-status">正在读取模型列表…</p>
          ) : Object.keys(declaredInputs).length > 0 ? (
            <details key={draft.id} className="llm-model-library__discovery-details">
              <summary title="由上游声明，非实际测试结果">
                <span role="status" className="llm-model-library__discovery-status">{discoveryHint || `上游模型 ${models.length} 个`}</span>
                <span className="llm-model-library__discovery-toggle">
                  上游输入能力
                  {Object.keys(declaredInputs).length !== models.length && <span> · {Object.keys(declaredInputs).length}</span>}
                  <ChevronDown size={14} aria-hidden="true" />
                </span>
              </summary>
              <ul className="llm-model-library__discovery-list" aria-label="上游声明的输入能力">
                {Object.entries(declaredInputs).map(([name, caps]) => (
                  <li key={name}>
                    <span className="llm-model-library__discovery-name">{name}</span>
                    <span className="llm-model-library__discovery-caps">
                      {LLM_PROVIDER_CAPABILITIES.filter((cap) => caps.includes(cap.id)).map((cap) => {
                        const Icon = { text: Type, image: ImageIcon, audio: AudioLines, video: Video }[cap.id];
                        return <Badge key={cap.id} variant="outline" size="compact"><Icon size={12} aria-hidden="true" />{cap.label}</Badge>;
                      })}
                      {!LLM_PROVIDER_CAPABILITIES.some((cap) => caps.includes(cap.id)) && <span className="text-muted-foreground">未声明</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <>
              {discoveryHint && <p role="status" className="llm-model-library__discovery-status">{discoveryHint}</p>}
              {models.length > 0 && <p className="llm-model-library__discovery-status">上游未声明输入能力，可在注册后手动设置</p>}
            </>
          )}
        </div>
      </div>
      {!draft.models?.length ? (
        <p className="llm-model-library__empty text-xs text-muted-foreground">还没有注册模型；可以输入已有模型名，也可以先从服务商拉取列表</p>
      ) : null}
      {draft.models?.length && !visibleLibraryModels.length ? (
        <p className="llm-model-library__empty text-xs text-muted-foreground" role="status">没有匹配的已注册模型</p>
      ) : null}
      {visibleLibraryModels.length > 0 && (
      <div className="llm-model-library__list-shell">
      <div className="llm-model-library__column-headings" aria-hidden="true">
        <span>模型 / 能力</span>
        <span>计费</span>
        <span>操作</span>
      </div>
      <ul aria-label="已注册模型" className="llm-model-library__list">
        {visibleLibraryModels.map((model) => {
          const isDefault = model.name === draft.default_model;
          const rules = model.pricing_rules || [];
          const explicitCurrency = normalizeDrawCostCurrency(model.pricing_currency);
          const defaultCurrency = normalizeDrawCostCurrency(costCurrency);
          const compatId = `llm-compat-${formPriceHintId}-${encodeURIComponent(model.name)}`;
          const effort = providerEfforts(draft, model);
          const priceCurrency = explicitCurrency || defaultCurrency;
          return (
            <li key={model.model_id || model.name} className="llm-model-library__row">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="break-all font-mono text-xs font-medium">{model.name}</span>
                  {isDefault && <span className="text-xs text-muted-foreground">默认</span>}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {(model.capabilities || []).map((cap) => LLM_PROVIDER_CAPABILITIES.find((item) => item.id === cap)?.label ?? cap).join("、") || "未单独设置能力"}
                  {model.model_effort ? ` · ${effort.label(model.model_effort)}` : ""}
                </p>
              </div>
              <p className="min-w-0 break-words text-xs text-muted-foreground">
                <span className="sr-only">计费：</span>
                {rules.length > 1 ? `${rules.length} 条价格规则${priceCurrency ? ` · ${priceCurrency}` : ""}` : rules[0] ? formatPricingRuleSummary(rules[0], priceCurrency) : "未单独配置价格"}
              </p>
              <Dialog>
                <DialogTrigger asChild>
                  <Button type="button" variant="outline" size="sm" icon={Pencil} aria-label={`编辑模型 ${model.name}`}>编辑</Button>
                </DialogTrigger>
                <DialogContent className="llm-model-library__dialog llm-model-library__dialog--price-sequence">
                  <DialogHeader className="llm-model-library__dialog-header">
                    <p aria-hidden="true" className="llm-model-library__dialog-kicker">模型库 <span aria-hidden="true">/</span> {draft.id}</p>
                    <DialogTitle className="llm-model-library__dialog-title">
                      <span className="sr-only">编辑模型：</span>{model.name}
                    </DialogTitle>
                    <DialogDescription>更改暂存在草稿，返回模型库后保存服务商才会生效</DialogDescription>
                  </DialogHeader>
                  <div className="min-h-0 space-y-3 overflow-y-auto px-0.5 py-1">
                    <div className="llm-model-library__editor-grid">
                      <section aria-label="模型信息与能力" className="llm-model-library__setting-group">
                        <div className="llm-model-library__dialog-context llm-model-price-sequence__heading">
                          <h4>模型</h4>
                          {isDefault ? <span className="text-xs font-medium text-muted-foreground">默认调用模型</span> : (
                            <Button type="button" variant="ghost" size="sm" onClick={() => setDefaultModel(model.name)}>设为默认</Button>
                          )}
                        </div>
                        <dl className="llm-model-price-sequence__identity">
                          <dt>服务商</dt><dd>{draft.id}</dd>
                          <dt>模型标识符</dt><dd className="font-mono">{model.name}</dd>
                        </dl>
                        <h4 className="llm-model-price-sequence__heading">模型能力</h4>
                        <div className="space-y-2">
                          <Label className="text-xs font-semibold">支持的输入</Label>
                          <div className="flex flex-wrap gap-1.5">
                            {LLM_PROVIDER_CAPABILITIES_EDITABLE.map((cap) => {
                              const active = (model.capabilities || []).includes(cap.id);
                              return (
                                <Button
                                  key={cap.id}
                                  type="button"
                                  size="sm"
                                  className="llm-model-library__capability"
                                  variant={active ? "default" : "outline"}
                                  aria-pressed={active}
                                  onClick={() => setRegisteredModelCapability(model.name, cap.id)}
                                >
                                  <Check className="llm-model-library__capability-check" aria-hidden />
                                  {cap.label}
                                </Button>
                              );
                            })}
                          </div>
                          <p className="text-xs text-muted-foreground">{(model.capabilities || []).length
                            ? "此模型使用上面的能力设置"
                            : `未单独指定，沿用服务商${(draft.capabilities || []).length ? "：" + (draft.capabilities || []).map((cap) => LLM_PROVIDER_CAPABILITIES.find((item) => item.id === cap)?.label ?? cap).join("、") : "默认设置"}`}</p>
                        </div>
                        <details className="llm-model-library__advanced llm-model-library__rule">
                          <summary><ChevronDown className="size-3.5" aria-hidden />进阶参数
                            {model.model_effort ? <span className="text-muted-foreground">· 思考强度已单独设置</span> : null}
                          </summary>
                          <div className="space-y-2">
                            <Label className="text-xs font-semibold">模型思考强度</Label>
                            <Select
                              value={model.model_effort || "default"}
                              onValueChange={(value) => setRegisteredModelEffort(model.name, value)}
                            >
                              <SelectTrigger className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] text-xs" aria-label="模型思考强度">
                                <SelectValue placeholder="沿用服务商" />
                              </SelectTrigger>
                              <SelectContent>
                                {effort.options.map((item) => (
                                  <SelectItem key={item.id || "default"} value={item.id || "default"}>
                                    {item.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            {effort.compat && (
                              <div className="flex min-w-0 items-center gap-2">
                                <Switch
                                  id={compatId}
                                  checked={model.reasoning_effort_none_on_disable === true}
                                  onCheckedChange={(checked) => setRegisteredModelEffort(model.name, model.model_effort || "", checked)}
                                />
                                <Label htmlFor={compatId} className="min-w-0 text-xs [overflow-wrap:anywhere]">关闭思考时附加 reasoning_effort=none</Label>
                              </div>
                            )}
                          </div>
                        </details>
                      </section>
                      <section aria-label="计费规则" className="llm-model-library__setting-group">
                        <div className="llm-model-library__price-heading llm-model-price-sequence__heading">
                          <h4>价格</h4>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button type="button" size="sm" variant="outline" icon={Plus}>添加价格</Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={() => addPricingRule(model.name, "token")}>按 Token 添加</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => addPricingRule(model.name, "per_request")}>按次添加</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                        <p className="text-xs text-muted-foreground">{pricingCurrencySupported
                          ? `同一模型价格共用币种 · ${explicitCurrency || `继承默认${defaultCurrency ? ` ${defaultCurrency}` : ""}`}；修改币种不换算金额`
                          : "旧版 Bot 使用全局币种；升级后可为模型单独选择币种"}</p>
                        {!rules.length && <p className="llm-model-library__empty text-xs text-muted-foreground">还没有单独的价格规则；可按 Token 或按次添加</p>}
                        {rules.map((rule, index) => {
                          const timeRanges = rangesOf(rule);
                          const hasTokenLimit = Boolean(rule.input_tokens_min || rule.input_tokens_max);
                          const hasCondition = hasTokenLimit || timeRanges.length > 0;
                          const basisId = `llm-price-${formPriceHintId}-${encodeURIComponent(model.name)}-${index}`;
                          return (
                          <section key={rule.id} className="llm-model-library__price-rule text-xs text-muted-foreground" aria-label={`价格规则 ${index + 1}`}>
                            <div className="llm-model-price-rule__head">
                              <div className="llm-model-price-rule__identity">
                                <span className="llm-model-price-sequence__rule-title font-medium text-foreground">
                                  {hasCondition ? "条件价格" : "默认价格"}
                                </span>
                                <Select value={rule.kind} onValueChange={(value) => setPricingRuleKind(model.name, rule.id, value as LlmProviderPricingRule["kind"])}>
                                <SelectTrigger aria-label={`规则 ${index + 1} 计费方式`} className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] min-w-0 w-28 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="token">按 Token</SelectItem><SelectItem value="per_request">按次</SelectItem></SelectContent>
                              </Select>
                              </div>
                              <Button type="button" size="sm" variant="ghost" className="llm-model-price-rule__remove px-2 text-xs" icon={Trash2} aria-label={`删除价格规则 ${index + 1}`} onClick={() => removePricingRule(model.name, rule.id)}>删除</Button>
                            </div>
                            <p id={basisId} className="llm-model-price-basis">
                              {rule.kind === "per_request" ? "按每次请求计价" : "按每百万 Token 计价"}
                              {!priceCurrency ? " · 未设置币种" : ""}
                            </p>
                            {rule.kind === "per_request" ? (
                              <ModelPriceField currency={priceCurrency} explicitCurrency={explicitCurrency} defaultCurrency={defaultCurrency} onCurrencyChange={pricingCurrencySupported ? (next) => setRegisteredModelCurrency(model.name, next) : undefined} basisId={basisId} label="每次请求单价" value={rule.price_per_request} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_per_request", value)} />
                            ) : (
                              <div className="grid grid-cols-2 gap-2">
                                <ModelPriceField currency={priceCurrency} explicitCurrency={explicitCurrency} defaultCurrency={defaultCurrency} onCurrencyChange={pricingCurrencySupported ? (next) => setRegisteredModelCurrency(model.name, next) : undefined} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.prompt} value={rule.price_in} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_in", value)} />
                                <ModelPriceField currency={priceCurrency} explicitCurrency={explicitCurrency} defaultCurrency={defaultCurrency} onCurrencyChange={pricingCurrencySupported ? (next) => setRegisteredModelCurrency(model.name, next) : undefined} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.completion} value={rule.price_out} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "price_out", value)} />
                              </div>
                            )}
                            {rule.kind === "token" ? (
                              <details className="llm-model-library__advanced llm-model-library__rule">
                                <summary><ChevronDown className="size-3.5" aria-hidden />缓存计价
                                  {(rule.cache_price_in || rule.cache_price_out) ? "（已设置）" : ""}
                                </summary>
                                <div className="grid grid-cols-2 gap-2">
                                  <ModelPriceField currency={priceCurrency} explicitCurrency={explicitCurrency} defaultCurrency={defaultCurrency} onCurrencyChange={pricingCurrencySupported ? (next) => setRegisteredModelCurrency(model.name, next) : undefined} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.cacheRead} value={rule.cache_price_in} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "cache_price_in", value)} />
                                  <ModelPriceField currency={priceCurrency} explicitCurrency={explicitCurrency} defaultCurrency={defaultCurrency} onCurrencyChange={pricingCurrencySupported ? (next) => setRegisteredModelCurrency(model.name, next) : undefined} basisId={basisId} label={AI_TOKEN_METRIC_LABELS.cacheWrite} value={rule.cache_price_out} onValueChange={(value) => setPricingRuleValue(model.name, rule.id, "cache_price_out", value)} />
                                </div>
                              </details>
                            ) : null}
                            <details className="llm-model-library__advanced llm-model-library__rule">
                              <summary>
                                <ChevronDown className="size-3.5" aria-hidden />
                                分时与适用条件
                                <span className="llm-model-price-sequence__hint">
                                  {timeRanges.length ? `${timeRanges.length} 个时段` : "全天"}
                                  {hasTokenLimit ? " · 有输入长度限制" : ""}
                                </span>
                              </summary>
                              <div className="grid grid-cols-2 gap-2">
                              <Input className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] font-mono text-xs" inputMode="numeric" value={rule.input_tokens_min || ""} placeholder="最少输入 Token（选填）" onChange={(event) => setPricingRuleValue(model.name, rule.id, "input_tokens_min", parseModelPrice(event.target.value))} />
                              <Input className="h-[var(--console-compact-row-height,36px)] min-h-[var(--console-compact-row-height,36px)] font-mono text-xs" inputMode="numeric" value={rule.input_tokens_max || ""} placeholder="最多输入 Token（选填）" onChange={(event) => setPricingRuleValue(model.name, rule.id, "input_tokens_max", parseModelPrice(event.target.value))} />
                            </div>
                              <p className="text-xs">不填输入长度或时段，对应条件不限</p>
                              <DailyRangesEditor ranges={timeRanges} onChange={(ranges) => setPricingRuleRanges(model.name, rule.id, ranges)} />
                            </details>
                          </section>
                          );
                        })}
                      </section>
                    </div>
                  </div>
                  <DialogFooter className="llm-model-library__dialog-footer">
                    <DialogClose asChild>
                      <Button type="button" size="sm" variant="ghost" icon={Trash2} disabled={isDefault}
                        onClick={() => removeRegisteredProviderModel(model.name)}>从模型库移除</Button>
                    </DialogClose>
                    <DialogClose asChild><Button type="button" size="sm" variant="outline">返回模型库</Button></DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </li>
          );
        })}
      </ul>
      </div>
      )}
    </div>
  );
}
