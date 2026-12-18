import { afterEach, describe, expect, it, vi } from "vitest";

const updates: unknown[] = [];
vi.mock("@/db", () => ({
  db: () => ({
    update: () => ({
      set: (data: unknown) => ({
        where: async () => {
          updates.push((data as { data: unknown }).data);
        },
      }),
    }),
  }),
}));

const { fetchCardInfo, refreshStaleCards } = await import("./cards");

const info = {
  provider: "github",
  name: "a/b",
  description: "",
  stars: 1,
  forks: 0,
  language: "",
  archived: false,
};
const respond = (status: number, body: unknown = {}) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => {
  vi.restoreAllMocks();
  updates.length = 0;
});

describe("fetchCardInfo", () => {
  it("tells missing things apart from outages", async () => {
    respond(404);
    expect(await fetchCardInfo({ provider: "github", owner: "a", repo: "b" })).toBeNull();
    vi.restoreAllMocks();
    respond(503);
    expect(await fetchCardInfo({ provider: "discord", code: "x" })).toBeUndefined();
  });

  it("only ever calls the two APIs, with the parts URL-encoded", async () => {
    const spy = respond(200, { full_name: "a/b" });
    await fetchCardInfo({ provider: "github", owner: "a", repo: "b" });
    await fetchCardInfo({ provider: "discord", code: "x" });
    expect(spy.mock.calls.map((c) => String(c[0]))).toEqual([
      "https://api.github.com/repos/a/b",
      "https://discord.com/api/v10/invites/x?with_counts=true",
    ]);
  });
});

describe("refreshStaleCards", () => {
  const now = Date.parse("2026-06-01T12:00:00Z");
  const card = (fetchedAt: string) => ({
    id: "1",
    type: "card",
    url: "https://github.com/a/b",
    data: { info, fetchedAt, gone: false },
  });

  it("leaves fresh cards alone", async () => {
    const spy = respond(200, { full_name: "a/b", stargazers_count: 5 });
    await refreshStaleCards([card("2026-06-01T10:00:00.000Z")], now);
    expect(spy).not.toHaveBeenCalled();
  });

  it("updates stale cards and marks deleted ones as gone", async () => {
    respond(200, { full_name: "a/b", stargazers_count: 5 });
    await refreshStaleCards([card("2026-05-31T00:00:00.000Z")], now);
    expect(updates[0]).toMatchObject({ info: { stars: 5 }, gone: false });
    vi.restoreAllMocks();
    respond(404);
    await refreshStaleCards([card("2026-05-31T00:00:00.000Z")], now);
    expect(updates[1]).toMatchObject({ info: { stars: 1 }, gone: true });
  });

  it("keeps old data through an outage, and waits before trying again", async () => {
    respond(500);
    await refreshStaleCards([card("2026-05-31T00:00:00.000Z")], now);
    expect(updates[0]).toMatchObject({ info: { stars: 1 }, gone: false });
    expect((updates[0] as { fetchedAt: string }).fetchedAt).toBe(new Date(now).toISOString());
  });
});
