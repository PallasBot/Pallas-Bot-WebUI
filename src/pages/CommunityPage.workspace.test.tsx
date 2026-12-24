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
  gallery: vi.fn(), createPost: vi.fn(), deletePost: vi.fn(),
}));

vi.mock("@/api/fullConsole", () => ({
  fetchCommunityStats: api.stats,
  fetchCommunityGallery: api.gallery,
  createCommunityGalleryPost: api.createPost,
  deleteCommunityGalleryPost: api.deletePost,
  fetchCorpusStatus: api.corpus,
  fetchFederationOnboarding: api.federation,
  peekCommunityStatsCache: () => undefined,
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

it("links all four views, supports browser back, and defers the federation request", async () => {
  const { router, user } = setup();
  const nav = within(screen.getByRole("navigation", { name: "统计与语料分区" }));
  expect(nav.getAllByRole("link").map((element) => element.textContent)).toEqual(["全网部署", "多机协同", "语料", "热词"]);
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
