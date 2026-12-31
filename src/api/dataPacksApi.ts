import { consoleOpenapiGet, consoleOpenapiPost, type ConsoleOpenapiPaths } from "./consoleOpenapiClient";
import type { components } from "./generated/pallasConsoleOpenapi";

export type DataPack = components["schemas"]["PackState"];
type Config = components["schemas"]["Policy"] | components["schemas"]["Automatic"];
export type PackAction = { config: Config } | { update: components["schemas"]["Update"] };

export async function fetchDataPacks() {
  const data = await consoleOpenapiGet<ConsoleOpenapiPaths["/pallas/api/data-packs"]["get"]>("/data-packs");
  if (!Array.isArray(data?.packs)) throw new Error("数据包列表响应异常");
  return data;
}

export async function submitPackAction(action: PackAction) {
  if ("config" in action) {
    await consoleOpenapiPost<ConsoleOpenapiPaths["/pallas/api/data-packs/config"]["post"]>("/data-packs/config", action.config);
  } else {
    await consoleOpenapiPost<ConsoleOpenapiPaths["/pallas/api/data-packs/update"]["post"]>("/data-packs/update", action.update);
  }
}

export function matchesPackConfig(data: components["schemas"]["Inventory"], config: Config) {
  if (!("id" in config)) return data.auto_update === config.auto_update;
  const pack = data.packs.find(item => item.id === config.id);
  return pack?.enabled === config.enabled && pack.auto_update === config.auto_update
    && pack.interval_hours === config.interval_hours;
}
