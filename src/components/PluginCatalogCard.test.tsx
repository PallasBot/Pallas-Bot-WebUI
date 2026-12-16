// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it } from "vitest";
import PluginCatalogCard from "./PluginCatalogCard";

afterEach(cleanup);

function renderCard(description?: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ul>
        <PluginCatalogCard
          plugin={{ name: "fixture", module: "fixture", metadata: { name: "示例插件", description } }}
          isFavorite={false}
          onToggleFavorite={() => {}}
          onSelect={() => {}}
        />
      </ul>
    </QueryClientProvider>,
  );
}

it("shows the module label only once when no description was provided", () => {
  renderCard();
  expect(screen.getByRole("heading", { name: "示例插件" })).toBeTruthy();
  expect(screen.getAllByText("fixture")).toHaveLength(1);
});

it("keeps a description that is distinct from the module label", () => {
  renderCard("实际插件说明");
  expect(screen.getByText("实际插件说明")).toBeTruthy();
  expect(screen.getAllByText("fixture")).toHaveLength(1);
});
