import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import ConfigSectionHeading from "./ConfigSectionHeading";

it("uses a theme-tinted section label with a decorative outline icon", () => {
  const markup = renderToStaticMarkup(<ConfigSectionHeading title="搜索服务" as="h4" id="search-group" />);
  expect(markup).toMatch(/<h4 id="search-group"/);
  expect(markup).toContain("config-section-heading__label");
  expect(markup).not.toContain("bg-[var(--primary)]");
  expect(markup).toContain("<svg");
  expect(markup).toContain("搜索服务</h4>");
});
