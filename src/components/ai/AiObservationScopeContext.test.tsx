// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, MemoryRouter, Outlet, RouterProvider, useLocation } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import {
  AiObservationScopeProvider,
  parseScopeBotId,
  parseScopeGroupId,
  useAiObservationScope,
} from "./AiObservationScopeContext";

afterEach(cleanup);

function ScopeProbe() {
  const { botId, groupId } = useAiObservationScope();
  return <div>{`${botId}/${groupId}`}</div>;
}

function EditableScopeProbe() {
  const location = useLocation();
  const { botId, groupId, setBotId, setGroupId } = useAiObservationScope();
  return (
    <>
      <div>{`${location.pathname}${location.search}|${botId}/${groupId}`}</div>
      <button onClick={() => setBotId("10002")}>set bot</button>
      <button onClick={() => setBotId("10003", { replace: true })}>replace bot</button>
      <button onClick={() => setGroupId("0")}>set private group</button>
    </>
  );
}

it("hydrates observation scope from governance detail query", () => {
  render(
    <MemoryRouter
      initialEntries={["/ai/session?bot=10001&group=20002&scene=group_chat"]}
    >
      <AiObservationScopeProvider>
        <ScopeProbe />
      </AiObservationScopeProvider>
    </MemoryRouter>,
  );

  expect(screen.getByText("10001/20002")).not.toBeNull();
});

it("replaces subsequent edits in the first pushed scope history entry", async () => {
  const router = createMemoryRouter(
    [{
      path: "/ai",
      element: (
        <AiObservationScopeProvider>
          <Outlet />
        </AiObservationScopeProvider>
      ),
      children: [{ path: "*", element: <EditableScopeProbe /> }],
    }],
    { initialEntries: ["/ai/tasks?bot=10001"] },
  );
  render(<RouterProvider router={router} />);

  fireEvent.click(screen.getByRole("button", { name: "set bot" }));
  await screen.findByText("/ai/tasks?bot=10002|10002/");
  fireEvent.click(screen.getByRole("button", { name: "replace bot" }));
  await screen.findByText("/ai/tasks?bot=10003|10003/");
  await router.navigate(-1);
  await waitFor(() => expect(screen.getByText("/ai/tasks?bot=10001|10001/")).not.toBeNull());
});

it("keeps scope and unrelated query parameters in sync with history navigation", async () => {
  const router = createMemoryRouter(
    [{
      path: "/ai",
      element: (
        <AiObservationScopeProvider>
          <Outlet />
        </AiObservationScopeProvider>
      ),
      children: [{ path: "*", element: <EditableScopeProbe /> }],
    }],
    { initialEntries: ["/ai/tasks?bot=10001&scene=group_chat"] },
  );
  render(<RouterProvider router={router} />);

  fireEvent.click(screen.getByRole("button", { name: "set private group" }));
  await screen.findByText("/ai/tasks?bot=10001&scene=group_chat&group=0|10001/0");
  fireEvent.click(screen.getByRole("button", { name: "set bot" }));
  await screen.findByText("/ai/tasks?bot=10002&scene=group_chat&group=0|10002/0");

  await router.navigate(-1);
  await waitFor(() => expect(screen.getByText("/ai/tasks?bot=10001&scene=group_chat&group=0|10001/0")).not.toBeNull());
  await router.navigate(1);
  await waitFor(() => expect(screen.getByText("/ai/tasks?bot=10002&scene=group_chat&group=0|10002/0")).not.toBeNull());
});

it("accepts only decimal integer scopes while retaining private group zero", () => {
  expect(parseScopeBotId("10001")).toBe(10001);
  expect(parseScopeBotId("1e4")).toBeNull();
  expect(parseScopeBotId("10001.5")).toBeNull();
  expect(parseScopeGroupId("0")).toBe(0);
  expect(parseScopeGroupId("2.5")).toBeNull();
  expect(parseScopeGroupId("2e3")).toBeNull();
});
