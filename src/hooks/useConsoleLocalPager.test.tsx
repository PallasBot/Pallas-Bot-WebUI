// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { useConsoleLocalPager } from "./useConsoleLocalPager";

afterEach(cleanup);
it.each([12, 20, 24])("uses active page size, not the default %i, to govern pager visibility", (initial) => {
  const { result, rerender } = renderHook(({ total, key }) => useConsoleLocalPager(total, key, initial), {
    initialProps: { total: initial, key: "all" },
  });
  expect(result.current.showPager).toBe(false);
  rerender({ total: initial + 1, key: "all" });
  expect(result.current.showPager).toBe(true);
  act(() => result.current.onPageSizeChange(4));
  act(() => result.current.onPageChange(2));
  rerender({ total: initial - 1, key: "filtered" });
  expect(result.current).toMatchObject({ page: 1, pageSize: 4, showPager: true });
  act(() => result.current.onPageChange(2));
  rerender({ total: 3, key: "filtered" });
  expect(result.current).toMatchObject({ page: 1, pageSize: 4, showPager: true });
  rerender({ total: 0, key: "filtered" });
  expect(result.current.showPager).toBe(false);
});
