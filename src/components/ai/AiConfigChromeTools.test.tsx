// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { AiConfigChromeProvider, useRegisterAiConfigChrome } from "@/components/ai/AiConfigChromeContext";
import AiConfigChromeTools, { AiConfigPageActions } from "@/components/ai/AiConfigChromeTools";
import PageMasthead from "@/components/PageMasthead";

const customRefresh = vi.fn();
const defaultRefresh = vi.fn();
const testAction = <button type="button">测试所有提供方</button>;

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
  expect(within(header).getByRole("button", { name: "测试所有提供方" })).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "刷新" })).toHaveLength(1);
  fireEvent.click(within(header).getByRole("button", { name: "刷新" }));
  expect(customRefresh).toHaveBeenCalledOnce();
  expect(defaultRefresh).not.toHaveBeenCalled();
  expect(screen.getByRole("combobox", { name: "配置分段" }).closest(".chrome-tools--wrap-narrow")).toBeTruthy();
  expect(within(header).queryByRole("combobox")).toBeNull();
});
