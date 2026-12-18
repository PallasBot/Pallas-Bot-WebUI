import { expect, it, vi } from "vitest";
import { probeMcpServer, mcpProbeErrorMessage } from "./mcpProbeApi";
const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock("./http", () => ({ http: api }));
it("only sends saved server ID and confirmation, and rejects malformed responses", async () => {
  const result = {server_id:"local",transport:"stdio",server_enabled:false,ok:true,error_code:"",
    tools:[{name:"read",enabled:true,read_only_hint:true}],truncated:false,elapsed_ms:1};
  api.post.mockResolvedValue({data:{ok:true,data:result}});
  const signal=new AbortController().signal;
  expect(await probeMcpServer("local",true,signal)).toEqual(result);
  expect(api.post).toHaveBeenCalledWith("/llm/tools/mcp/probe",{server_id:"local",confirm_stdio:true},{ timeout:30000,signal });
  api.post.mockResolvedValue({data:{ok:true,data:{...result,server_id:"different"}}});
  await expect(probeMcpServer("local",true)).rejects.toThrow("invalid_mcp_probe_result");
  expect(mcpProbeErrorMessage("arbitrary upstream error")).toBe("连接测试未完成，请检查服务配置");
});
