// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CommunityPage from "./CommunityPage";
import CommunityGalleryLegacyRedirect from "./CommunityGalleryPage";

const api = vi.hoisted(() => ({
  peek: vi.fn(),
  stats: vi.fn(), corpus: vi.fn(), federation: vi.fn(), pluginConfig: vi.fn(), save: vi.fn(),
  gallery: vi.fn(), createPost: vi.fn(), deletePost: vi.fn(),
}));

vi.mock("@/api/fullConsole", () => ({
  fetchCommunityStats: api.stats,
  fetchCommunityGallery: api.gallery,
  createCommunityGalleryPost: api.createPost,
  deleteCommunityGalleryPost: api.deletePost,
  fetchCorpusStatus: api.corpus,
  fetchFederationOnboarding: api.federation,
  peekCommunityStatsCache: api.peek,
  peekHomeOverviewCache: () => undefined,
  probeCommunityConnectivity: vi.fn(),
}));
vi.mock("@/api/console", () => ({ fetchPluginConfig: api.pluginConfig, putPluginConfig: api.save }));
vi.mock("@/components/CorpusWordCloud", () => ({
  default: () => <p>演示热词</p>,
  COMMUNITY_HOT_TAB_OPTIONS: [{ value: "fleet", label: "机群" }],
}));

const SECRET = "only-for-this-test-a1";
beforeEach(() => {
  vi.clearAllMocks();
  api.stats.mockResolvedValue({ deployments_total: 25, deployments_online: 5, bots_online_sum: 12,
    federation: { members_total: 10, members_online: 5, coord_active_deployments: 3 } });
  api.corpus.mockResolvedValue({
    deployment: { community_stats_enabled: true }, sources: {},
    control_plane: { enabled: true, instance_secret_configured: true, bootstrap_valid: false },
  });
  api.federation.mockResolvedValue({
    bootstrap_enabled: true, instance_secret: SECRET, federate_id: "test-pool",
    pool_stats: { members_total: 10, members_online: 5, coord_active_deployments: 3 },
  });
  api.gallery.mockResolvedValue({ posts: [{ id: "own-post", nickname: "牛牛", text: "已有投稿", created_unix: 1 }] });
  api.createPost.mockResolvedValue({ id: "new" });
  api.deletePost.mockResolvedValue(undefined);
  api.pluginConfig.mockResolvedValue({ fields: [{ name: "deployment_name", current: "演示机" }] });
});
afterEach(cleanup);

function setup(url = "/community") {
  const router = createMemoryRouter([{ path: "/community", element: <CommunityPage /> }, { path: "/community-gallery", element: <CommunityGalleryLegacyRedirect /> }], { initialEntries: [url] });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><RouterProvider router={router} /></QueryClientProvider>);
  return { router, user: userEvent.setup() };
}

it("revalidates a stale module snapshot on mount", async () => {
  api.peek.mockReturnValueOnce({ data: { deployments_online: 1 }, ts: Date.now() - 120_000 });
  setup();
  await waitFor(() => expect(api.stats).toHaveBeenCalledTimes(1));
});

it("links all four views, supports browser back, and defers the federation request", async () => {
  const { router, user } = setup();
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  expect(nav.getAllByRole("link").map((element) => element.textContent)).toEqual(["全网部署", "多机协同", "语料", "热词"]);
  expect(api.federation).not.toHaveBeenCalled();
  expect(api.gallery).not.toHaveBeenCalled();
  await user.click(nav.getByRole("link", { name: /^多机协同/ }));
  expect(await screen.findByRole("heading", { name: "本机协同状态" })).not.toBeNull();
  expect(router.state.location.hash).toBe("#community-federation");
  await screen.findByDisplayValue("演示机");
  expect(api.federation).not.toHaveBeenCalled();
  await user.click(screen.getByText("接入与排查"));
  await waitFor(() => expect(api.federation).toHaveBeenCalledTimes(1));
  await act(() => router.navigate(-1));
  expect(nav.getByRole("link", { name: "全网部署", current: "page" })).not.toBeNull();
});

it("keeps disabled sources out of the lookup order and distinguishes automatic registration from access", async () => {
  api.corpus.mockResolvedValue({
    merge_order: ["local", "fed", "community"], composite_active: true,
    sources: {
      local: { enabled: true, readable: true },
      fed: { configured: true, enabled: false },
      community: { wanted: true, enabled: true, auto_enroll: true, readable: false },
    },
  });
  api.stats.mockResolvedValue({ corpus_enabled: false });
  setup("/community#community-local");
  expect(await screen.findByText("等待自动登记")).not.toBeNull();
  expect(screen.getByText("当前可读：本机")).not.toBeNull();
  expect(screen.getByText("社区中心未开放共享语料")).not.toBeNull();
});

it("does not request deployment or corpus snapshots when refreshing heat rankings", async () => {
  const { user } = setup("/community#community-hot");
  await user.click(screen.getByRole("button", { name: "刷新" }));
  expect(api.stats).not.toHaveBeenCalled();
  expect(api.corpus).not.toHaveBeenCalled();
});

it("keeps the onboarding secret out of the DOM until intentionally revealed", async () => {
  const { user } = setup("/community#community-federation");
  await screen.findByText("心跳在线");
  expect(screen.queryByText(SECRET, { exact: true })).toBeNull();
  await user.click(screen.getByText("接入与排查"));
  expect(await screen.findByRole("button", { name: "显示密钥" })).not.toBeNull();
  expect(screen.queryByText(SECRET, { exact: true })).toBeNull();
  await user.click(screen.getByRole("button", { name: "显示密钥" }));
  expect(screen.getByText(SECRET, { exact: true })).not.toBeNull();
  await user.click(screen.getByRole("button", { name: "隐藏密钥" }));
  expect(screen.queryByText(SECRET, { exact: true })).toBeNull();
  const name = screen.getByRole("textbox", { name: "部署显示名" }) as HTMLInputElement;
  await waitFor(() => expect(name.value).toBe("演示机"));
  expect((screen.getByRole("button", { name: "保存" }) as HTMLButtonElement).disabled).toBe(true);
  expect(api.save).not.toHaveBeenCalled();
});

it("manual refresh bypasses the community statistics read cache", async () => {
  const { user } = setup();
  await waitFor(() => expect(api.stats).toHaveBeenCalledWith({}));
  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.stats).toHaveBeenLastCalledWith({ bypassCache: true }));
  expect(api.federation).not.toHaveBeenCalled();
});


it.each([
  "/community#community-gallery",
  "/community?from=legacy#community-gallery",
  "/community-gallery?from=legacy",
  "/community-gallery/?from=legacy",
])("redirects closed community gallery bookmarks without requesting submissions: %s", async (url) => {
  const { router, user } = setup(url);
  await waitFor(() => {
    expect(router.state.location.pathname).toBe("/community");
    expect(router.state.location.hash).toBe("#community-deploy");
    expect(api.stats).toHaveBeenCalledWith({});
  });
  if (url.includes("?")) expect(router.state.location.search).toBe("?from=legacy");
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  expect(nav.getByRole("link", { name: "全网部署", current: "page" })).not.toBeNull();
  expect(nav.queryByRole("link", { name: "社区投稿" })).toBeNull();
  expect(screen.queryByRole("button", { name: "投稿到社区中心" })).toBeNull();
  expect(router.state.historyAction).toBe("REPLACE");
  await waitFor(() => expect(api.corpus).toHaveBeenCalled());
  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.stats).toHaveBeenLastCalledWith({ bypassCache: true }));
  expect(api.gallery).not.toHaveBeenCalled();
  expect(api.createPost).not.toHaveBeenCalled();
  expect(api.deletePost).not.toHaveBeenCalled();
  expect(api.federation).not.toHaveBeenCalled();
});

it("keeps corpus and hot word navigation usable after submissions close", async () => {
  const { router, user } = setup();
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  await user.click(nav.getByRole("link", { name: "语料" }));
  expect(router.state.location.hash).toBe("#community-corpus");
  expect(nav.getByRole("link", { name: "语料", current: "page" })).not.toBeNull();
  await user.click(nav.getByRole("link", { name: "热词" }));
  expect(await screen.findAllByText("演示热词")).toHaveLength(2);
  expect(router.state.location.hash).toBe("#community-hot");
  expect(api.gallery).not.toHaveBeenCalled();
});

it("does not conflate disabled reporting with failure to read community statistics", async () => {
  api.stats.mockRejectedValue(new Error("center unavailable"));
  api.corpus.mockResolvedValue({ deployment: { community_stats_enabled: false }, sources: {} });
  setup();
  await screen.findByText("社区统计暂不可用；检测网络与中心地址");
  expect(screen.queryByText(/确认本机已开启/)).toBeNull();
});

it("labels reported account totals, center corpus availability, and Redis estimates without conflating them", async () => {
  api.stats.mockResolvedValue({ deployments_total: 25, deployments_online: 5, bots_online_sum: 12, corpus_enabled: true, catalog_bots_online_sum: 23 });
  api.corpus.mockResolvedValue({ deployment: { community_stats_enabled: false }, sources: { community: { enabled: false, enrolled: false } } });
  api.federation.mockResolvedValue({ pool_stats: { members_total: 10, members_online: 5, coord_active_deployments: null } });
  const { user } = setup();
  await user.click(await screen.findByRole("button", { name: /在线统计口径/ }));
  await screen.findByText(/未按 QQ 去重/);
  expect(await screen.findByText("已开放")).not.toBeNull();
  expect(screen.getByText(/公开名册会向中心提供 Bot QQ/)).not.toBeNull();
  await user.click(screen.getByRole("link", { name: /^多机协同/ }));
  await user.click(screen.getByText("接入与排查"));
  await screen.findByText("去重活跃（估计）");
  await user.click(screen.getByRole("button", { name: /社区协同池统计口径/ }));
  expect(screen.getByText(/非实时名册/)).not.toBeNull();
  expect(screen.getByText("去重活跃（估计）").nextElementSibling?.textContent).toBe("—");
});

it("does not prompt a configured deployment to enroll again", async () => {
  api.corpus.mockResolvedValue({
    deployment: { community_stats_enabled: true }, sources: {},
    control_plane: { enabled: true, instance_secret_configured: true, bootstrap_valid: true, federate_id: "test-pool", coord_redis_configured: true, federate_ingress_enabled: "auto" },
  });
  const { user } = setup("/community#community-federation");
  await screen.findAllByText("test-pool");
  expect(screen.queryByText(/尚未确认/)).toBeNull();
  expect(screen.queryByText(/向维护者获取实例密钥/)).toBeNull();
  await user.click(screen.getByText("接入与排查"));
  expect(screen.queryByText(/持续未就绪/)).toBeNull();
});

it("explains private pool credentials when auto enrollment cannot supply them", async () => {
  api.corpus.mockResolvedValue({
    deployment: { community_stats_enabled: true }, sources: {},
    control_plane: { enabled: true, instance_secret_configured: false, bootstrap_valid: false, coord_redis_configured: false },
  });
  api.federation.mockResolvedValue({ bootstrap_enabled: true, federate_id: "private-pool", instance_secret: null });
  const { user } = setup("/community#community-federation");
  await user.click(screen.getByText("接入与排查"));
  expect(await screen.findByText(/中心未公开密钥；向维护者获取实例密钥/)).not.toBeNull();
});

it("explains auto registration's dependency on statistics only when the user has enabled community corpus but is not connected", async () => {
  api.corpus.mockResolvedValue({ deployment: { community_stats_enabled: false }, sources: { community: { enabled: true, wanted: true, readable: false, auto_enroll: true } } });
  setup("/community#community-corpus");
  expect(await screen.findByText(/自动登记依赖在线统计/)).not.toBeNull();
});

it("distinguishes read permission from actual remote lookups", async () => {
  api.corpus.mockResolvedValue({
    merge_order: ["local", "community"], composite_active: true, remote_find_mode: "off",
    sources: { local: { enabled: true, readable: true }, community: { enabled: true, readable: true, writable: false } },
  });
  setup("/community#community-corpus");
  await screen.findByText("当前接话只查本机");
  expect(screen.queryByText(/本机 → 社区共享池/)).toBeNull();
});
