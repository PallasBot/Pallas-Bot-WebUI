// @vitest-environment jsdom
import { useRef } from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { configTarget, useConfigTargetReveal } from "./useConfigTargetReveal";

afterEach(cleanup);

function Fixture({ visit, ready = true, field = "target" }: { visit: string; ready?: boolean; field?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useConfigTargetReveal(ref, configTarget(`?field=${field}`, "", visit));
  return <div ref={ref}>
    <details><summary>高级设置</summary>
      {ready && <div data-config-field="target" className="plugin-config-form-item"><label>目标<input /></label></div>}
      <div data-config-field="other">无关配置</div>
    </details>
  </div>;
}

it("waits for asynchronous fields, opens collapsed details and highlights only the target without focusing its input", async () => {
  const { rerender } = render(<Fixture visit="1" ready={false} />);
  rerender(<Fixture visit="1" />);
  const field = screen.getByLabelText("目标").closest("[data-config-field]")!;
  await waitFor(() => expect(field.hasAttribute("data-config-search-highlight")).toBe(true));
  expect(field.closest("details")?.open).toBe(true);
  expect(screen.getByText("无关配置").hasAttribute("data-config-search-highlight")).toBe(false);
  expect(document.activeElement).not.toBe(screen.getByLabelText("目标"));
  rerender(<Fixture visit="2" field="other" />);
  await waitFor(() => expect(screen.getByText("无关配置").hasAttribute("data-config-search-highlight")).toBe(true));
  expect(field.hasAttribute("data-config-search-highlight")).toBe(false);
  rerender(<Fixture visit="3" field="" />);
  expect(screen.getByText("无关配置").hasAttribute("data-config-search-highlight")).toBe(false);
});
