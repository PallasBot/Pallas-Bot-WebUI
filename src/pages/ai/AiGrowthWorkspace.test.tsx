// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router-dom";
import { expect, it, vi } from "vitest";
import AiGrowthWorkspace from "./AiGrowthWorkspace";

vi.mock("@/components/ai/AiGovernanceScopeFields", () => ({ default: () => null }));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname + location.search + location.hash}</output>;
}

it("keeps scope and hash when redirecting the legacy memory settings view", async () => {
  const router = createMemoryRouter([
    { path: "/ai/memory", element: <AiGrowthWorkspace kind="memory" /> },
    { path: "/ai/config/memory", element: <LocationProbe /> },
  ], { initialEntries: ["/ai/memory?view=settings&bot=10001&group=20002&scene=group_chat&filter=kept#retrieve"] });
  render(<RouterProvider router={router} />);
  expect((await screen.findByTestId("location")).textContent)
    .toBe("/ai/config/memory?bot=10001&group=20002&scene=group_chat#retrieve");
});
