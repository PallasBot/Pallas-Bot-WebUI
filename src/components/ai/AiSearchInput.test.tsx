// @vitest-environment jsdom
import { useState } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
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
