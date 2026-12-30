// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HandoverView } from "@/app/handover-view";
import type { Handover, HandoverItem } from "@/lib/handover/types";

const HTML = `<img src=x onerror=alert(1)><script>alert(2)</script>`;
const sample = { hotel: { id: "h", name: `Test ${HTML}`, timezone: "+08:00" }, events: [], proseText: "log" };

const item = (extra: Partial<HandoverItem> = {}): HandoverItem => ({
  topic: "wifi", text: "", title: "Room 5 – Wifi", detail: "Wifi is down.", priority: "act", state: "still_open",
  refs: ["e1"], action: "Check the wifi.", flags: ["The guest is unknown."], ...extra,
});
const handover = (morningDate: string, extra: Partial<Handover> = {}): Handover => ({
  morningDate, items: [item()], sources: { e1: { text: "wifi down again" } }, warnings: [], ...extra,
});

/** Every request waits until the test answers it. */
let calls: { morning: string; signal: AbortSignal; answer: (body: unknown, status?: number) => void; fail: () => void }[];
beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    expect([url, init.method]).toEqual(["/handover", "POST"]);
    return new Promise<Response>((resolve, reject) => {
      calls.push({
        morning: JSON.parse(init.body as string).morningDate,
        signal: init.signal!,
        answer: (body, status = 200) => resolve(Response.json(body, { status })),
        fail: () => reject(new TypeError("fetch failed")),
      });
    });
  });
  render(<HandoverView sample={sample} mornings={["2026-05-29", "2026-05-30"]} />);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("handover page", () => {
  it("loads the latest morning and groups items by priority in plain words", async () => {
    expect(screen.getByRole("status").textContent).toMatch(/Loading.*Saturday 30 May 2026/);
    calls[0].answer(handover("2026-05-30", { items: [
      item(), item({ title: "Room 6 – Aircon", priority: "pending", state: "new_tonight" }), item({ title: "Lobby – Leak", priority: "fyi", state: "newly_resolved", action: null, flags: [] }),
    ] }));
    const act = within(await screen.findByRole("region", { name: /Act now \(1\)/ }));
    act.getByText("Room 5 – Wifi");
    act.getByText("Still open from earlier");
    act.getByText("Check the wifi.");
    act.getByText("The guest is unknown.");
    within(screen.getByRole("region", { name: /Pending \(1\)/ })).getByText("New tonight");
    within(screen.getByRole("region", { name: /For your information \(1\)/ })).getByText("Resolved overnight");
  });

  it("shows the original text and its ID behind View source", async () => {
    calls[0].answer(handover("2026-05-30"));
    const summary = await screen.findByText(/View source \(1\)/);
    const details = summary.closest("details")!;
    expect(details.open).toBe(false);
    await userEvent.click(summary);
    expect(details.open).toBe(true);
    within(details).getByText("e1");
    within(details).getByText("wifi down again");
  });

  it("removes old results at once and ignores a late answer for the other morning", async () => {
    calls[0].answer(handover("2026-05-30"));
    await screen.findByText("Room 5 – Wifi");
    await userEvent.click(screen.getByRole("radio", { name: /29 May/ }));
    expect(screen.queryByText("Room 5 – Wifi")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: /30 May/ }));
    expect(calls.map(({ morning }) => morning)).toEqual(["2026-05-30", "2026-05-29", "2026-05-30"]);
    expect(calls[1].signal.aborted).toBe(true);
    calls[1].answer(handover("2026-05-29", { items: [item({ title: "Old item" })] }));
    calls[2].answer(handover("2026-05-30", { items: [item({ title: "Right item" })] }));
    await screen.findByText("Right item");
    expect(screen.queryByText("Old item")).toBeNull();
  });

  it("refuses an answer for the wrong morning", async () => {
    calls[0].answer(handover("2026-05-29"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/does not fit the selected morning/);
    expect(screen.queryByText("Room 5 – Wifi")).toBeNull();
  });

  it("shows a failure and retries the same morning", async () => {
    calls[0].answer({ error: "The night log could not be read.", requestId: "r-1" }, 503);
    expect((await screen.findByRole("alert")).textContent).toMatch(/30 May.*could not be read.*r-1.*not mean the night was quiet/);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.queryByRole("alert")).toBeNull();
    calls[1].fail();
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not be reached/);
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    calls[2].answer(handover("2026-05-30"));
    await screen.findByText("Room 5 – Wifi");
    expect(calls.map(({ morning }) => morning)).toEqual(Array(3).fill("2026-05-30"));
  });

  it("does not present an empty feed as a quiet night", async () => {
    calls[0].answer(handover("2026-05-30", { items: [], sources: {}, warnings: ["No input received; verify the feed."] }));
    await screen.findByText("No input received; verify the feed.");
    screen.getByText(/no items to show. This does not mean the night was quiet/);
  });

  it("shows HTML in any field as plain text", async () => {
    calls[0].answer(handover("2026-05-30", {
      items: [item({ title: HTML, detail: HTML, action: HTML, flags: [HTML], refs: [HTML] })],
      sources: { [HTML]: { text: HTML } },
      warnings: [HTML, `${HTML}. ${"long ".repeat(60)}`],
    }));
    await screen.findByRole("region", { name: /Act now/ });
    expect(document.querySelectorAll("img, script")).toHaveLength(0);
    expect(document.body.textContent!.split("<img src=x onerror=alert(1)>").length - 1).toBeGreaterThanOrEqual(9);
  });

  it("collapses a long warning but keeps its full text, and shows short warnings first", async () => {
    const long = `Some of the night log is not used. Please read it: ${"“Hello.” ".repeat(40)}`;
    calls[0].answer(handover("2026-05-30", { warnings: [long, "Two entries disagree."] }));
    const warnings = await screen.findByRole("region", { name: "Warnings (2)" });
    const details = warnings.querySelector("details")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Some of the night log is not used. Show full text");
    expect(details.querySelector("p")!.textContent).toBe(long);
    const short = within(warnings).getByText("Two entries disagree.");
    expect(short.compareDocumentPosition(details) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("can be used with the keyboard", async () => {
    await userEvent.tab();
    expect((document.activeElement as HTMLInputElement).value).toBe("2026-05-30");
    await userEvent.keyboard("{ArrowLeft}");
    expect(calls.at(-1)!.morning).toBe("2026-05-29");
    calls.at(-1)!.answer({ error: "Down." }, 503);
    (await screen.findByRole("button", { name: "Retry" })).focus();
    await userEvent.keyboard("{Enter}");
    expect(document.activeElement!.className).toBe("results");
  });
});
