// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AiConfigChromeProvider, useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigChromeTools, { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";

const customRefresh = vi.fn();
const defaultRefresh = vi.fn();
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const testAction = <button type="button">测试所有服务商</button>;

function Section() {
  useRegisterAiConfigChrome({ trailing: testAction, onRefresh: customRefresh });
  return null;
}

it("puts page actions only in the masthead while leaving selectors in a wrapping toolbar", () => {
  render(
    <MemoryRouter initialEntries={["/ai/config/provider"]}>
      <AiConfigChromeProvider search="" setSearch={() => undefined}>
        <PageMasthead
          title="大模型配置"
          responsiveActions
          actions={<AiConfigPageActions onRefresh={defaultRefresh} />}
        />
        <AiConfigChromeTools section="provider" onSectionChange={() => undefined} />
        <Section />
      </AiConfigChromeProvider>
    </MemoryRouter>,
  );

  const header = screen.getByRole("banner");
  expect(within(header).getByRole("button", { name: "测试所有服务商" })).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "刷新" })).toHaveLength(1);
  fireEvent.click(within(header).getByRole("button", { name: "刷新" }));
  expect(customRefresh).toHaveBeenCalledOnce();
  expect(defaultRefresh).not.toHaveBeenCalled();
  expect(screen.getByRole("combobox", { name: "配置分段" }).closest(".chrome-tools--wrap-narrow")).toBeTruthy();
  expect(within(header).queryByRole("combobox")).toBeNull();
});


it("uses the refresh icon and keeps it busy for the actual override request", async () => {
  let finish!: () => void;
  const deferred = new Promise<void>((resolve) => { finish = resolve; });
  customRefresh.mockReturnValueOnce(deferred);
  render(
    <MemoryRouter>
      <AiConfigChromeProvider search="" setSearch={() => undefined}>
        <PageMasthead title="AI 配置" actions={<AiConfigPageActions onRefresh={defaultRefresh} showLabel />} />
        <Section />
      </AiConfigChromeProvider>
    </MemoryRouter>,
  );
  const button = screen.getByRole("button", { name: "刷新" });
  expect(button.querySelector("svg")?.getAttribute("data-icon-motion")).toBe("spin");
  fireEvent.click(button);
  expect(button.getAttribute("aria-busy")).toBe("true");
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(button.querySelector("svg")?.classList.contains("motion-safe:animate-spin")).toBe(true);
  fireEvent.click(button);
  expect(customRefresh).toHaveBeenCalledOnce();
  expect(defaultRefresh).not.toHaveBeenCalled();
  await act(async () => finish());
  await waitFor(() => expect(button.getAttribute("aria-busy")).toBe("false"));
  expect(button.querySelector("svg")?.getAttribute("data-icon-motion")).toBe("spin");
});
