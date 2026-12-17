import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import ConfigSectionHeading from "./ConfigSectionHeading";

it("pairs the section heading with the active primary theme colors", () => {
  const markup = renderToStaticMarkup(<ConfigSectionHeading title="搜索服务" as="h4" id="search-group" />);
  expect(markup).toMatch(/<h4 id="search-group"/);
  expect(markup).toContain("bg-[var(--primary)]");
  expect(markup).toContain("text-[var(--primary-foreground)]");
  expect(markup).toContain(">搜索服务</h4>");
});
