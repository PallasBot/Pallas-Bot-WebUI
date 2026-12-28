// @vitest-environment jsdom
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import PasswordInput from "@/components/ui/password-input";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

afterEach(cleanup);

describe("Input adapter", () => {
  it("keeps controlled value, native props, and change events", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Controlled() {
      const [value, setValue] = React.useState("first");
      return (
        <Input
          aria-label="Account name"
          placeholder="Name"
          value={value}
          data-field="account"
          onChange={(e) => {
            onChange(e.target.value);
            setValue(e.target.value);
          }}
        />
      );
    }
    render(<Controlled />);

    const input = screen.getByRole("textbox", { name: "Account name" }) as HTMLInputElement;
    expect(input.placeholder).toBe("Name");
    expect(input.autocomplete).toBe("off");
    expect(input.value).toBe("first");
    expect(input.getAttribute("data-field")).toBe("account");
    await user.type(input, "2");
    expect(input.value).toBe("first2");
    expect(onChange).toHaveBeenLastCalledWith("first2");
  });

  it.each([Input, Textarea])("keeps IME preedit local and commits only the candidate", (Field) => {
    const onChange = vi.fn();
    const onKeyDown = vi.fn();
    function Controlled() {
      const [value, setValue] = React.useState("前");
      return <Field aria-label="Chinese" value={value} onKeyDown={onKeyDown}
        onChange={(event) => { onChange(event.currentTarget.value); setValue(event.currentTarget.value); }} />;
    }
    render(<Controlled />);
    const field = screen.getByLabelText("Chinese") as HTMLInputElement | HTMLTextAreaElement;
    fireEvent.compositionStart(field);
    fireEvent.change(field, { target: { value: "前n" } });
    fireEvent.change(field, { target: { value: "前ni" } });
    expect(field.value).toBe("前ni");
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: "Enter", keyCode: 229 });
    expect(onKeyDown).not.toHaveBeenCalled();
    fireEvent.compositionEnd(field, { data: "你", target: { value: "前你" } });
    expect(field.value).toBe("前你");
    expect(onChange.mock.calls).toEqual([["前你"]]);
    fireEvent.change(field, { target: { value: "前你好" } });
    expect(onChange.mock.calls).toEqual([["前你"], ["前你好"]]);
    fireEvent.keyDown(field, { key: "Enter", keyCode: 13 });
    expect(onKeyDown).toHaveBeenCalledTimes(1);
  });

  it("forwards number attributes and disabled state", () => {
    render(<Input aria-label="Port" type="number" min={1} max={65535} disabled value="8080" onChange={() => {}} />);

    const input = screen.getByRole("spinbutton", { name: "Port" }) as HTMLInputElement;
    expect(input.type).toBe("number");
    expect(input.min).toBe("1");
    expect(input.max).toBe("65535");
    expect(input.disabled).toBe(true);
    expect(input.value).toBe("8080");
  });

  it("defaults ordinary searches and textareas off but honors explicit authentication and OTP hints", () => {
    render(<>
      <Input type="search" aria-label="Search" />
      <Input type="password" aria-label="Third-party secret" />
      <Input type="password" aria-label="Login" autoComplete="current-password" />
      <Input type="tel" aria-label="Phone" autoComplete="tel" />
      <Input aria-label="Code" autoComplete="one-time-code" />
      <Textarea aria-label="Configuration text" />
    </>);
    expect(screen.getByLabelText("Search").getAttribute("autocomplete")).toBe("off");
    expect(screen.getByLabelText("Third-party secret").getAttribute("autocomplete")).toBe("new-password");
    expect(screen.getByLabelText("Login").getAttribute("autocomplete")).toBe("current-password");
    expect(screen.getByLabelText("Phone").getAttribute("autocomplete")).toBe("tel");
    expect(screen.getByLabelText("Code").getAttribute("autocomplete")).toBe("one-time-code");
    expect(screen.getByLabelText("Configuration text").getAttribute("autocomplete")).toBe("off");
  });

  it("merges a caller className without dropping the control styling", () => {
    render(<Input aria-label="Merged" className="form-field__control" value="" onChange={() => {}} />);

    const input = screen.getByRole("textbox", { name: "Merged" });
    expect(input.classList).toContain("form-field__control");
    expect(input.classList).toContain("min-h-[var(--console-row-height,40px)]");
  });
});

describe("PasswordInput", () => {
  it("keeps configuration secrets masked until toggled and retains the autocomplete hint", async () => {
    const user = userEvent.setup();
    render(<PasswordInput aria-label="Token" fieldLabel="内容" variant="config" autoComplete="new-password" defaultValue="secret" />);

    const input = screen.getByLabelText("Token") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.autocomplete).toBe("new-password");
    const toggle = screen.getByRole("button", { name: "显示内容" });
    expect(toggle.getAttribute("type")).toBe("button");
    expect(toggle.getAttribute("data-control-size")).toBe("icon-sm");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    await user.click(toggle);
    expect(input.type).toBe("text");
    expect(input.autocomplete).toBe("new-password");
    expect(screen.getByRole("button", { name: "隐藏内容" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "隐藏内容" }));
    expect(input.type).toBe("password");
  });

  it("keeps a plain password field masked without a reveal control", () => {
    render(<Input aria-label="Plain password" type="password" defaultValue="secret" />);

    expect((screen.getByLabelText("Plain password") as HTMLInputElement).type).toBe("password");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("disables both the field and the reveal control", () => {
    render(<PasswordInput aria-label="Disabled token" fieldLabel="内容" variant="config" disabled defaultValue="secret" />);

    expect((screen.getByLabelText("Disabled token") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "显示内容" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
