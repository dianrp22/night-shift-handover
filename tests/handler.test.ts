import { describe, expect, it, vi } from "vitest";
import { createHandler, ProseReadError } from "@/lib/handover/handler";
import { event, prose, request } from "./fixtures/make";

const post = (body: unknown) =>
  new Request("http://test/handover", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

describe("POST /handover", () => {
  it("returns 400 for bad JSON and bad fields", async () => {
    const POST = createHandler(async () => []);
    expect((await POST(post("{ nope"))).status).toBe(400);
    const response = await POST(post({ ...request("2027-02-30", []) }));
    expect(response.status).toBe(400);
    expect((await response.json()).problems.join(" ")).toMatch(/morningDate/);
  });

  it("returns a handover, and reads prose only when there is some", async () => {
    const entry = prose("2027-01-12", "Aircon in 5 is broken.", { topic: "aircon", rooms: ["5"] });
    const read = vi.fn(async () => [entry]);
    const POST = createHandler(read);
    const empty = await POST(post(request("2027-01-12", [])));
    expect(empty.status).toBe(200);
    expect((await empty.json()).warnings).toEqual(["No input received; verify the feed."]);
    expect(read).not.toHaveBeenCalled();
    const full = await (await POST(post(request("2027-01-12", [event("2027-01-12T01:00", "Aircon broken.", { room: "5" })], [entry])))).json();
    expect(full.items).toHaveLength(1);
    expect(full.items[0].refs).toHaveLength(2);
  });

  it.each([
    [new ProseReadError("down"), 503],
    [new Error("bug"), 500],
  ])("returns an error without items when reading fails (%s)", async (error, status) => {
    const POST = createHandler(async () => { throw error; });
    const response = await POST(post(request("2027-01-12", [], [prose("2027-01-12", "x")])));
    expect(response.status).toBe(status);
    expect(await response.json()).not.toHaveProperty("items");
  });
});
