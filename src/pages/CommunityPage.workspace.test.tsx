// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import CommunityPage from "./CommunityPage";
import CommunityGalleryLegacyRedirect from "./CommunityGalleryPage";

const api = vi.hoisted(() => ({
  stats: vi.fn(), corpus: vi.fn(), federation: vi.fn(), pluginConfig: vi.fn(), save: vi.fn(),
  gallery: vi.fn(), instances: vi.fn(), createPost: vi.fn(), deletePost: vi.fn(),
}));

vi.mock("@/api/fullConsole", () => ({
  fetchCommunityStats: api.stats,
  fetchCommunityGallery: api.gallery,
  fetchInstances: api.instances,
  createCommunityGalleryPost: api.createPost,
  deleteCommunityGalleryPost: api.deletePost,
  fetchCorpusStatus: api.corpus,
  fetchFederationOnboarding: api.federation,
  peekCommunityStatsCache: () => undefined,
  peekHomeOverviewCache: () => undefined,
  probeCommunityConnectivity: vi.fn(),
}));
vi.mock("@/hooks/useBotFavorites", () => ({ useBotFavorites: () => ({ favorites: [], toggleFavorite: vi.fn() }) }));
vi.mock("@/api/console", () => ({ fetchPluginConfig: api.pluginConfig, putPluginConfig: api.save }));
vi.mock("@/components/CorpusWordCloud", () => ({
  default: () => <p>演示热词</p>,
  COMMUNITY_HOT_TAB_OPTIONS: [{ value: "fleet", label: "机群" }],
}));

const SECRET = "only-for-this-test-a1";
beforeEach(() => {
  vi.clearAllMocks();
  api.stats.mockResolvedValue({ deployments_total: 25, deployments_online: 5, bots_online_sum: 12 });
  api.corpus.mockResolvedValue({
    deployment: { community_stats_enabled: true }, sources: {},
    control_plane: { enabled: true, instance_secret_configured: true, bootstrap_valid: false },
  });
  api.federation.mockResolvedValue({
    bootstrap_enabled: true, instance_secret: SECRET, federate_id: "test-pool",
    pool_stats: { members_total: 10, members_online: 5, coord_active_deployments: 3 },
  });
  api.gallery.mockResolvedValue({ posts: [{ id: "own-post", nickname: "牛牛", text: "已有投稿", created_unix: 1 }] });
  api.instances.mockResolvedValue({ nonebot_bots: [], db_bot_configs: [], bot_profiles: {} });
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

it("links all five views, supports browser back, and defers the federation request", async () => {
  const { router, user } = setup();
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  expect(nav.getAllByRole("link").map((element) => element.textContent)).toEqual(["全网部署", "多机协同", "语料", "热词", "社区投稿"]);
  expect(api.federation).not.toHaveBeenCalled();
  expect(api.gallery).not.toHaveBeenCalled();
  await user.click(nav.getByRole("link", { name: /^多机协同/ }));
  expect(await screen.findByRole("heading", { name: "本机协同状态" })).not.toBeNull();
  expect(router.state.location.hash).toBe("#community-federation");
  await waitFor(() => expect(api.federation).toHaveBeenCalled());
  await act(() => router.navigate(-1));
  expect(nav.getByRole("link", { name: "全网部署", current: "page" })).not.toBeNull();
});

it("keeps the onboarding secret out of the DOM until intentionally revealed", async () => {
  const { user } = setup("/community#community-federation");
  await screen.findByText("近期在线");
  expect(screen.queryByText(SECRET, { exact: true })).toBeNull();
  await user.click(screen.getByText("接入信息与排查"));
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


it.each(["/community#community-gallery", "/community-gallery?from=legacy"])("opens the consolidated gallery and preserves old bookmarks: %s", async (url) => {
  const { router, user } = setup(url);
  expect(await screen.findByText("已有投稿")).not.toBeNull();
  expect(router.state.location.pathname).toBe("/community");
  expect(router.state.location.hash).toBe("#community-gallery");
  if (url.includes("?")) expect(router.state.location.search).toBe("?from=legacy");
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  expect(nav.getByRole("link", { name: "社区投稿", current: "page" })).not.toBeNull();
  expect(api.gallery).toHaveBeenCalledWith({ mine: true, limit: 30 });
  expect(api.stats).not.toHaveBeenCalled();
  expect(api.corpus).not.toHaveBeenCalled();
  expect(api.federation).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "刷新" }));
  await waitFor(() => expect(api.gallery).toHaveBeenCalledTimes(2));
  expect(api.stats).not.toHaveBeenCalled();
});

it("allows submission and explicitly confirmed withdrawal within the gallery tab", async () => {
  const { user } = setup();
  await user.click(within(screen.getByRole("navigation", { name: "统计与语料分区" })).getByRole("link", { name: "社区投稿" }));
  await screen.findByText("已有投稿");
  await user.type(screen.getByRole("textbox", { name: "正文" }), "新的投稿");
  await user.click(screen.getByRole("button", { name: "投稿到社区中心" }));
  await waitFor(() => expect(api.createPost).toHaveBeenCalledWith({
    text: "新的投稿", nickname: "牛牛", avatarUrl: "", botQq: null, source: "manual", image: null,
  }));
  await user.click(screen.getByRole("button", { name: "撤下" }));
  expect(await screen.findByRole("alertdialog")).not.toBeNull();
  expect(api.deletePost).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "确认撤下" }));
  await waitFor(() => expect(api.deletePost).toHaveBeenCalledWith("own-post"));
  expect(api.save).not.toHaveBeenCalled();
});
