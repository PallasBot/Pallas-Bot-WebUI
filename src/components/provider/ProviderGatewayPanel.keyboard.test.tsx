// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ProviderGatewayPanel from "./ProviderGatewayPanel";

const confirm = vi.hoisted(() => vi.fn(async () => false));
vi.mock("@/hooks/useConsoleConfirm", () => ({ useConsoleConfirm: () => ({ confirm, confirmDialog: null }) }));
vi.mock("@/api/consoleApi", () => ({
  fetchLlmProvidersConfig: vi.fn(async () => ({ providers: [] })),
  fetchLlmProviderModels: vi.fn(async () => ({ models: [] })),
}));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it("activates the focused removal button without opening the parent gateway editor", async () => {
  const user = userEvent.setup();
  const patch = vi.fn();
  const longProvider = "provider-".repeat(45);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<MemoryRouter><QueryClientProvider client={client}>
    <ProviderGatewayPanel fieldValues={{ pallas_image_provider_id: longProvider, pallas_image_api_backends: JSON.stringify([{ provider_id: "backup" }]) }} onFieldsPatch={patch} />
  </QueryClientProvider></MemoryRouter>);
  const hint = screen.getByText(`沿用 ${longProvider}`);
  expect(hint.getAttribute("title")).toBe(`沿用 ${longProvider}`);
  expect(hint.className).toContain("truncate");
  expect(hint.className).not.toContain("shrink-0");
  const button = await screen.findByRole("button", { name: "删除备线" });
  button.focus();
  await user.keyboard("{Enter}");
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ title: "删除备选网关" }));
  expect(patch).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});
