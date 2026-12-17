// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ConfigFieldHelp from "./ConfigFieldHelp";
import PluginConfigFieldShell from "./PluginConfigFieldShell";
import type { PluginConfigField } from "@/api/console";

vi.mock("@/hooks/useBotFavorites", () => ({
  useBotFavorites: () => ({ favorites: new Set(), toggleFavorite: vi.fn() }),
}));

const title = "主动跟进上限";
const explanation = "只影响 Agent 主动跟进。\n".repeat(40);
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

function renderHelp(fieldHelp: boolean) {
  const field = {
    name: "fixture", kind: "int", required: false, secret: false,
    description: explanation, env_key: "FIXTURE", label: title, default: 3, current: 3,
  } as PluginConfigField;
  render(
    <QueryClientProvider client={queryClient}>
      <div data-testid="page-scroller">
        {fieldHelp
          ? <PluginConfigFieldShell field={field} modelValue="3" onValueChange={vi.fn()} />
          : <ConfigFieldHelp title={title} description={explanation} />}
      </div>
      <button type="button">Outside</button>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each([true, false])("shared config help (%s = field shell)", (fieldHelp) => {
  it("keeps help open on its own scroll, closes when the surrounding page scrolls", async () => {
    const user = userEvent.setup();
    renderHelp(fieldHelp);
    const trigger = screen.getByRole("button", { name: `查看 ${title} 说明` });
    await user.click(trigger);
    const tooltip = await screen.findByRole("tooltip");
    const scroll = tooltip.querySelector<HTMLElement>(".plugin-config-field-popover__scroll")!;
    expect(document.activeElement).toBe(scroll);
    fireEvent.scroll(scroll);
    expect(screen.getByRole("tooltip")).toBe(tooltip);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    fireEvent.scroll(screen.getByTestId("page-scroller"));
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("pinned help supports keyboard focus and Escape restores trigger", async () => {
    const user = userEvent.setup();
    renderHelp(fieldHelp);
    const trigger = screen.getByRole("button", { name: `查看 ${title} 说明` });
    trigger.focus();
    await user.keyboard("{Enter}");
    const tooltip = await screen.findByRole("tooltip");
    expect(document.activeElement).toBe(tooltip.querySelector(".plugin-config-field-popover__scroll"));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(trigger);

    await user.click(trigger);
    expect(screen.getByRole("tooltip")).toBeTruthy();
    await user.click(trigger);
    expect(screen.queryByRole("tooltip")).toBeNull();

    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
