// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TaskBodySection from "./TaskBodySection";
import { formatLocalDateTime } from "@/utils/localDateTime";

const setting = vi.hoisted(() => ({ enabled: true, isError: false, hours: 24, failedHours: undefined as number | undefined }));
vi.mock("@/api/taskBodyApi", async importOriginal => ({
  ...await importOriginal<typeof import("@/api/taskBodyApi")>(),
  useTaskBodySetting: () => ({ data: { enabled: setting.enabled, retention_hours: setting.hours, failed_draw_hours: setting.failedHours }, isError: setting.isError }),
}));

const thumbnail = "data:image/webp;base64,AAAA";
const newThumbnail = "data:image/webp;base64,BBBB";
const referenceBody = (expiresAt = Date.now() / 1000 + 3600) => ({
  expires_at: expiresAt,
  input_text: "模拟需求",
  output_text: "模拟结果",
  references: [{ name: "角色甲", thumbnail }, { name: "不可读取的引用", thumbnail: "https://example.invalid/private.png" }],
});
const openButton = () => screen.getByRole("button", { name: "放大参考图缩略图 · 角色甲" });

beforeEach(() => { setting.enabled = true; setting.isError = false; setting.hours = 24; setting.failedHours = undefined; });
afterEach(cleanup);

it("renders a small named thumbnail only, enlarges the identical data URL, and returns keyboard focus", async () => {
  const body = referenceBody();
  const user = userEvent.setup();
  render(<TaskBodySection body={body} submittedAt={Date.now()/1000} />);
  expect(screen.queryByText("不可读取的引用")).toBeNull();
  expect(screen.getByText("角色甲")).toBeTruthy();
  expect(screen.getByText(`正文最晚保留至 ${formatLocalDateTime(new Date(body.expires_at * 1000), "minutes")}`)).toBeTruthy();
  expect(openButton().hasAttribute("disabled")).toBe(true);
  fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
  const button = openButton();
  button.focus();
  await user.keyboard("{Enter}");
  const dialog = screen.getByRole("dialog", {name:"参考图缩略图 · 角色甲"});
  expect(within(dialog).getByAltText("参考图 1 · 角色甲").getAttribute("src")).toBe(thumbnail);
  expect(within(dialog).queryByRole("link")).toBeNull();
  expect(within(dialog).getByText("仅放大已保存的缩略图，不提供原图")).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button));
});

it("does not enlarge a broken thumbnail", () => {
  render(<TaskBodySection body={referenceBody()} submittedAt={Date.now()/1000} />);
  fireEvent.error(screen.getByAltText("参考图 1 · 角色甲"));
  expect(openButton().hasAttribute("disabled")).toBe(true);
  expect(screen.getByText("图片不可用")).toBeTruthy();
  fireEvent.click(openButton());
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("removes an open modal immediately when the opt-in body expires", () => {
  vi.useFakeTimers();
  try {
    render(<TaskBodySection body={referenceBody(Date.now()/1000 + 1)} submittedAt={Date.now()/1000} />);
    fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
    fireEvent.click(openButton());
    expect(screen.getByRole("dialog")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByAltText("参考图 1 · 角色甲")).toBeNull();
    expect(screen.getByText("已超过正文保留时间，任务时间线仍可查看")).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it.each(["disabled","setting-error","different-body","source-changed"])("closes open preview when %s", kind => {
  const body = referenceBody();
  const { rerender } = render(<TaskBodySection body={body} submittedAt={Date.now()/1000} />);
  fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
  fireEvent.click(openButton());
  expect(screen.getByRole("dialog")).toBeTruthy();
  if (kind === "disabled") setting.enabled = false;
  if (kind === "setting-error") setting.isError = true;
  rerender(<TaskBodySection body={kind === "different-body" ? null
    : kind === "source-changed" ? {...body,references:[{name:"角色甲",thumbnail:newThumbnail}]} : body} submittedAt={Date.now()/1000} />);
  expect(screen.queryByRole("dialog")).toBeNull();
  if (kind === "source-changed") {
    expect(screen.getByAltText("参考图 1 · 角色甲").getAttribute("src")).toBe(newThumbnail);
    expect(openButton().hasAttribute("disabled")).toBe(true);
    rerender(<TaskBodySection body={body} submittedAt={Date.now()/1000} />);
    fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
    expect(screen.queryByRole("dialog")).toBeNull();
  } else {
    expect(screen.queryByAltText("参考图 1 · 角色甲")).toBeNull();
  }
});

it("removes a failed draw's open thumbnail at its original deadline without expiring the extended text", () => {
  vi.useFakeTimers();
  try {
    setting.hours = 48;
    setting.failedHours = 168;
    const expiresAt = Date.now()/1000 + (168 - 48) * 3600 + 1;
    const body = referenceBody(expiresAt);
    render(<TaskBodySection body={body} submittedAt={Date.now()/1000} failedDraw />);
    expect(screen.getByText(`缩略图最晚保留至 ${formatLocalDateTime(new Date((expiresAt - (168-48)*3600) * 1000), "minutes")}`)).toBeTruthy();
    fireEvent.load(screen.getByAltText("参考图 1 · 角色甲"));
    fireEvent.click(openButton());
    expect(screen.getByRole("dialog")).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1100); });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("region",{name:"角色参考图"})).toBeNull();
    expect(screen.getByText("角色参考图缩略图已过期")).toBeTruthy();
    expect(screen.getByText("模拟需求")).toBeTruthy();
    expect(screen.getByText(`正文最晚保留至 ${formatLocalDateTime(new Date(expiresAt * 1000), "minutes")}`)).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});
