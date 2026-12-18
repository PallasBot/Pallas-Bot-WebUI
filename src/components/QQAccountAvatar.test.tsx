// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import QQAccountAvatar from "./QQAccountAvatar";

const mocked = vi.hoisted(() => ({
  show: vi.fn(() => vi.fn()),
  subscribe: vi.fn(() => vi.fn()),
  getSource: vi.fn((account: string) => `https://q1.qlogo.cn/g?nk=${account}`),
  displayError: vi.fn(),
}));
vi.mock("@/utils/qqAvatarCache", () => ({
  normalizeAvatarAccount: String,
  qqAvatarCache: mocked,
}));

let callbacks: IntersectionObserverCallback[] = [];
class Observer {
  disconnect = vi.fn();
  observe = vi.fn();
  constructor(callback: IntersectionObserverCallback) { callbacks.push(callback); }
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); callbacks = []; });
function visible(index: number, isIntersecting = true) {
  act(() => callbacks[index]([{ isIntersecting } as IntersectionObserverEntry], {} as IntersectionObserver));
}

it("loads only on viewport entry, never shows the previously selected account during an identity change", () => {
  vi.stubGlobal("IntersectionObserver", Observer);
  const view = render(<QQAccountAvatar account="10001" width={44} height={44} />);
  expect(view.container.querySelector("img")?.getAttribute("src")).toBeNull();
  expect(mocked.show).not.toHaveBeenCalled();
  visible(0);
  expect(mocked.show).toHaveBeenCalledExactlyOnceWith("10001");
  expect(view.container.querySelector("img")?.getAttribute("src")).toContain("10001");
  view.rerender(<QQAccountAvatar account="10001" width={44} height={44} />);
  expect(mocked.show).toHaveBeenCalledTimes(1);
  view.rerender(<QQAccountAvatar account="10002" width={44} height={44} />);
  expect(view.container.querySelector("img")?.getAttribute("src")).toBeNull();
  expect(mocked.show).toHaveBeenCalledTimes(1);
  visible(1);
  expect(mocked.show).toHaveBeenLastCalledWith("10002");
  expect(view.container.querySelector("img")?.getAttribute("src")).toContain("10002");
  visible(1, false);
  expect(mocked.show).toHaveBeenCalledTimes(2);
});
