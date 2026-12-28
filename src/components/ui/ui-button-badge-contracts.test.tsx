// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { Badge, type BadgeProps } from "@/components/ui/badge";

afterEach(cleanup);

describe("Button hierarchy", () => {
  it("keeps accent, tonal, outlined, and bare actions distinct, including links", () => {
    render(
      <>
        <Button>Save</Button>
        <Button asChild variant="secondary"><a href="/plugins">Configure</a></Button>
        <Button variant="outline">Refresh</Button>
        <Button variant="ghost">More</Button>
      </>,
    );

    expect(screen.getByRole("button", { name: "Save" }).classList).toContain("bg-[var(--accent)]");
    const configure = screen.getByRole("link", { name: "Configure" });
    expect(configure.className).toContain("var(--control-secondary-bg,");
    expect(configure.className).toContain("var(--control-secondary-border,");
    const refresh = screen.getByRole("button", { name: "Refresh" });
    expect(refresh.classList).toContain("bg-[var(--control-bg,#fff)]");
    expect(refresh.className).not.toContain("--control-secondary-");
    expect(screen.getByRole("button", { name: "More" }).classList).toContain("bg-transparent");
  });
});

describe("Button native behavior", () => {
  it("forwards an explicit type and native props", () => {
    render(
      <Button type="submit" aria-label="Submit form" data-field="save">
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Submit form" }) as HTMLButtonElement;
    expect(button.type).toBe("submit");
    expect(button.getAttribute("data-field")).toBe("save");
  });

  it("preserves native click semantics and the disabled guard", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { unmount } = render(<Button onClick={onClick}>Activate</Button>);

    await user.click(screen.getByRole("button", { name: "Activate" }));
    expect(onClick).toHaveBeenCalledTimes(1);

    unmount();
    render(
      <Button disabled onClick={onClick}>
        Blocked
      </Button>,
    );
    const disabled = screen.getByRole("button", { name: "Blocked" }) as HTMLButtonElement;
    expect(disabled.disabled).toBe(true);
    await user.click(disabled);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("Badge", () => {
  it("uses the expected semantic classes", () => {
    const cases: Array<[BadgeProps["variant"], string]> = [
      ["default", "badge--info"],
      ["secondary", "badge--neutral"],
      ["outline", "badge--outline"],
      ["success", "badge--success"],
      ["warn", "badge--warning"],
      ["muted", "badge--muted"],
      ["destructive", "badge--danger"],
    ];

    for (const [variant, expectedClass] of cases) {
      const label = `${variant}-badge`;
      const view = render(
        <Badge variant={variant} title={label}>
          {label}
        </Badge>,
      );
      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByTitle(label).className).toContain(expectedClass);
      view.unmount();
    }
  });

  it("forwards attributes and caller classes on secondary badges", () => {
    render(
      <Badge variant="secondary" title="Status" data-kind="federation" className="custom-badge">
        Enabled
      </Badge>,
    );

    const badge = screen.getByTitle("Status");
    expect(badge.className).toContain("badge--neutral");
    expect(badge.className).toContain("custom-badge");
    expect(badge.getAttribute("data-kind")).toBe("federation");
    expect(screen.getByText("Enabled")).toBeTruthy();
  });
});
