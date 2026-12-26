// @vitest-environment jsdom
import { useState } from "react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import SearchInput from "@/components/SearchInput";
import AiSearchInput from "./AiSearchInput";

afterEach(cleanup);

it.each([{ disabled: true }, { readOnly: true }])("hides clear for %o", props => {
  render(<AiSearchInput {...props} value="deep" onValueChange={() => {}} />);
  expect(screen.queryByRole("button", { name: "清除搜索" })).toBeNull();
});

function ControlledSearch() {
  const [value, setValue] = useState("deep");
  return <AiSearchInput aria-label="搜索模型" placeholder="搜索模型" value={value} onValueChange={setValue} />;
}

it("clears the query with the shared clear button and returns focus to the search field", async () => {
  const user = userEvent.setup();
  render(<ControlledSearch />);
  const input = screen.getByRole("searchbox", { name: "搜索模型" }) as HTMLInputElement;
  expect(input.value).toBe("deep");
  expect(input.autocomplete).toBe("off");
  expect(input.name).toBe("search-搜索模型");
  await user.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole("button", { name: "清除搜索" })).toBeNull();
});

it("does not submit a surrounding form when clearing with keyboard or pointer", async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  function SearchForm() {
    const [value, setValue] = useState("task-123");
    return (
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <SearchInput value={value} onValueChange={setValue} aria-label="搜索任务" />
        <button type="submit">查询</button>
      </form>
    );
  }
  render(<SearchForm />);
  const input = screen.getByRole("searchbox", { name: "搜索任务" }) as HTMLInputElement;
  await user.click(input);
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "清除搜索" }));
  await user.keyboard("{Enter}");
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(submit).not.toHaveBeenCalled();

  await user.type(input, "again");
  await user.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(input.value).toBe("");
  expect(submit).not.toHaveBeenCalled();
});

it("does not rewrite the URL until the Chinese candidate is confirmed", () => {
  function RouteSearch() {
    const [params, setParams] = useSearchParams();
    return <><SearchInput aria-label="搜索插件" value={params.get("q") ?? ""}
      onValueChange={(value) => setParams((previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set("q", value); else next.delete("q");
        return next;
      }, { replace: true })} />
      <output>{params.toString()}</output></>;
  }
  render(<MemoryRouter initialEntries={["/plugins?category=core"]}><RouteSearch /></MemoryRouter>);
  const field = screen.getByRole("searchbox") as HTMLInputElement;
  fireEvent.compositionStart(field);
  fireEvent.change(field, { target: { value: "n" } });
  fireEvent.change(field, { target: { value: "niu" } });
  expect(field.value).toBe("niu");
  expect(screen.getByText("category=core")).toBeTruthy();
  fireEvent.compositionEnd(field, { data: "牛", target: { value: "牛" } });
  expect(field.value).toBe("牛");
  expect(screen.getByText("category=core&q=%E7%89%9B")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "清除搜索" }));
  expect(field.value).toBe("");
  expect(screen.getByText("category=core")).toBeTruthy();
});
