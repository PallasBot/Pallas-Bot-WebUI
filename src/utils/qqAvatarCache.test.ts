// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { AVATAR_REFRESH_COOLDOWN, AVATAR_TTL, normalizeAvatarAccount, QQAvatarCache } from "./qqAvatarCache";

const image = () => new Image();
const raw = (account: string) => `https://q1.qlogo.cn/g?b=qq&nk=${account}&s=160`;
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };

afterEach(() => localStorage.clear());

it("canonicalizes account IDs without accepting malformed or imprecise values", () => {
  expect(normalizeAvatarAccount(" 00123 ")).toBe("123");
  for (const id of ["", "123abc", "-1", "1e4", "12 34", "999999999999999999999"]) {
    expect(normalizeAvatarAccount(id)).toBe("");
  }
});

it("loads the original URL only when visible, shares one in-flight request, and persists a stable, non-sliding success TTL", async () => {
  let now = 100_000;
  const load = vi.fn(async (_url: string) => image());
  const cache = new QQAvatarCache(localStorage, () => now, load);
  const unsubscribe = cache.subscribe("10001", vi.fn());
  await tick();
  expect(load).not.toHaveBeenCalled();
  const hide1 = cache.show("10001");
  const hide2 = cache.show("10001");
  await tick();
  expect(load).toHaveBeenCalledExactlyOnceWith(raw("10001"));
  expect(cache.getSource("10001")).toBe(raw("10001"));
  hide1(); hide2(); unsubscribe();
  now += AVATAR_TTL - 1;
  const hide3 = cache.show("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(1);
  hide3();
  const restored = new QQAvatarCache(localStorage, () => now, load);
  const hide4 = restored.show("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(1);
  hide4();
  now++;
  const hide5 = restored.show("10001");
  await tick();
  expect(load).toHaveBeenLastCalledWith(`${raw("10001")}&t=${now}`);
  expect(restored.getSource("10001")).toBe(`${raw("10001")}&t=${now}`);
  hide5();
});

it("manually refreshes only the currently visible account; cooldown and pending requests are deduplicated", async () => {
  let now = 100_000;
  const load = vi.fn(async (_url: string) => image());
  const cache = new QQAvatarCache(localStorage, () => now, load);
  const hide1 = cache.show("10001");
  const hide2 = cache.show("10002");
  await tick();
  hide2();
  cache.refresh("10002");
  cache.refresh("10001"); // First explicit refresh works even immediately after initial success.
  cache.refresh("10001");
  await tick();
  expect(load.mock.calls.map(args => args[0])).toEqual([raw("10001"), raw("10002"), `${raw("10001")}&t=${now}`]);
  cache.refresh("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(3);
  now += AVATAR_REFRESH_COOLDOWN;
  cache.refresh("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(4);
  expect(cache.getSource("10002")).toBe(raw("10002"));
  hide1();
  cache.refresh("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(4);
});

it("keeps the previous successful source on refresh failure and persists backoff across remount and reload", async () => {
  let now = 1_000_000;
  const load = vi.fn<(url: string) => Promise<HTMLImageElement | null>>().mockResolvedValueOnce(image()).mockResolvedValueOnce(null).mockResolvedValue(image());
  const cache = new QQAvatarCache(localStorage, () => now, load);
  const hide = cache.show("10001");
  await tick();
  cache.refresh("10001");
  await tick();
  expect(cache.getSource("10001")).toBe(raw("10001"));
  cache.refresh("10001");
  hide();
  const restored = new QQAvatarCache(localStorage, () => now, load);
  let hide2 = restored.show("10001");
  restored.refresh("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(2);
  hide2();
  now += 5 * 60 * 1000;
  hide2 = restored.show("10001");
  restored.refresh("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(3);
  expect(restored.getSource("10001")).toBe(`${raw("10001")}&t=${now}`);
  hide2();
});

it("initial failure uses placeholder and retries only after backoff on another visible entry", async () => {
  let now = 1_000_000;
  const load = vi.fn<(url: string) => Promise<HTMLImageElement | null>>().mockResolvedValueOnce(null).mockResolvedValue(image());
  const cache = new QQAvatarCache(localStorage, () => now, load);
  let hide = cache.show("10001");
  await tick();
  expect(cache.getSource("10001")).toBeUndefined();
  hide();
  hide = cache.show("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(1);
  hide();
  now += 5 * 60 * 1000;
  await tick();
  expect(load).toHaveBeenCalledTimes(1);
  hide = cache.show("10001");
  await tick();
  expect(load).toHaveBeenCalledTimes(2);
  expect(cache.getSource("10001")).toBe(raw("10001"));
  hide();
});

it("bounds persisted metadata and ignores invalid records; cold display errors don't loop", async () => {
  const now = 1_000_000;
  const load = vi.fn(async (_url: string) => image());
  const cache = new QQAvatarCache(localStorage, () => now, load);
  for (let i = 1; i <= 140; i++) {
    const hide = cache.show(String(i));
    await tick();
    hide();
  }
  const saved = JSON.parse(localStorage.getItem("pallas_qq_avatar_cache_v1")!);
  expect(Object.keys(saved)).toHaveLength(128);
  const hide = cache.show("140");
  cache.displayError("140", raw("140"));
  cache.displayError("140", raw("140"));
  await tick();
  expect(cache.getSource("140")).toBeUndefined();
  expect(load).toHaveBeenCalledTimes(140);
  hide();
});
