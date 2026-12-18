import { afterEach, expect, it, vi } from "vitest";
import { previewAiInstall } from "@/api/console";
import { http } from "@/api/http";
afterEach(() => vi.restoreAllMocks());
it.each([[404,"Not Found"],[405,"Method Not Allowed"]])("only known old route absence permits compatibility %s", async (status, detail) => {
  vi.spyOn(http,"post").mockRejectedValue({ isAxiosError:true,response:{status,data:{detail}} });
  expect(await previewAiInstall({action:"bootstrap"})).toBeUndefined();
});
it.each([[401,"Not authenticated"],[403,"Forbidden"],[404,"hidden by policy"],[503,"Unavailable"],[undefined,undefined]])("does not bypass preflight on request failure %s", async (status, detail) => {
  vi.spyOn(http,"post").mockRejectedValue({ isAxiosError:true,response:{status,data:{detail}} });
  await expect(previewAiInstall({action:"bootstrap"})).rejects.toBeTruthy();
});
