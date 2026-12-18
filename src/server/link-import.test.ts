import { afterEach, describe, expect, it, vi } from "vitest";
import { importFromPage } from "./link-import";

const html = (body: string) =>
  new Response(body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

afterEach(() => vi.unstubAllGlobals());

describe("importFromPage", () => {
  it("never fetches an unsupported host", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const res = await importFromPage("http://169.254.169.254/latest/meta-data");
    expect(res.ok).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("follows redirects within supported services", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(redirect("/studio-new"))
      .mockResolvedValueOnce(html(`<a href="https://shop.example.com">Shop</a>`));
    vi.stubGlobal("fetch", fetch);
    expect(await importFromPage("solo.to/studio")).toEqual({
      ok: true,
      links: [{ title: "Shop", url: "https://shop.example.com/", kind: "link" }],
    });
    expect(fetch.mock.calls[1][0]).toBe("https://solo.to/studio-new");
  });

  it("refuses a redirect to anywhere else", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(redirect("http://127.0.0.1:8080/admin"));
    vi.stubGlobal("fetch", fetch);
    const res = await importFromPage("solo.to/studio");
    expect(res).toMatchObject({ ok: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reports missing pages, non-HTML and empty pages", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 404 })));
    expect(await importFromPage("solo.to/nobody")).toMatchObject({ ok: false });
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(new Response("{}", { headers: { "content-type": "application/json" } })),
    );
    expect(await importFromPage("solo.to/x")).toMatchObject({ ok: false });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(html("<p>nothing</p>")));
    expect(await importFromPage("solo.to/x")).toMatchObject({ ok: false });
  });

  it("treats network failures as temporary", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    expect(await importFromPage("solo.to/x")).toEqual({
      ok: false,
      error: "Couldn't reach that site just now. Try again in a minute.",
    });
  });
});
