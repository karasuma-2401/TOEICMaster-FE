import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ping proxy", () => {
  it("uses runtime backend and health timeout configuration on each request", async () => {
    vi.stubEnv("API_BASE_URL", "http://api:8080");
    vi.stubEnv("API_HEALTH_TIMEOUT_MS", undefined);
    const mock = vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          Response.json({ service: "TOEICMaster", status: "ok" }),
        ),
      );
    vi.stubGlobal("fetch", mock);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    expect(
      (await GET(new Request("http://localhost/api/system/ping"))).status,
    ).toBe(200);
    vi.stubEnv("API_HEALTH_TIMEOUT_MS", "23000");
    expect(
      (await GET(new Request("http://localhost/api/system/ping"))).status,
    ).toBe(200);

    expect(String(mock.mock.calls[0][0])).toBe(
      "http://api:8080/api/v1/system/ping",
    );
    expect(timeout.mock.calls).toEqual([[15_000], [23_000]]);
  });
  it("uses the legacy backend route when a local backend has not adopted v1", async () => {
    vi.stubEnv("API_BASE_URL", "http://api:8080");
    vi.stubEnv("API_HEALTH_TIMEOUT_MS", "19000");
    const mock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(
        Response.json({ service: "TOEICMaster", status: "ok" }),
      );
    vi.stubGlobal("fetch", mock);
    const timeout = vi.spyOn(AbortSignal, "timeout");

    expect(
      (await GET(new Request("http://localhost/api/system/ping"))).status,
    ).toBe(200);
    expect(mock.mock.calls.map(([url]) => String(url))).toEqual([
      "http://api:8080/api/v1/system/ping",
      "http://api:8080/api/system/ping",
    ]);
    expect(timeout.mock.calls).toEqual([[19_000], [19_000]]);
  });
  it("hides upstream details on errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("sensitive connection details")),
    );
    const response = await GET(new Request("http://localhost/api/system/ping"));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("sensitive");
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
  });
  it("rejects invalid configuration without issuing a request", async () => {
    vi.stubEnv("API_BASE_URL", "file:///etc/passwd");
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    expect(
      (await GET(new Request("http://localhost/api/system/ping"))).status,
    ).toBe(502);
    expect(mock).not.toHaveBeenCalled();
  });

  it("forwards client headers through the shared BFF boundary and disables response caching", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ service: "TOEICMaster", status: "ok" }),
      );
    vi.stubGlobal("fetch", fetchMock);
    const response = await GET(
      new Request("http://localhost/api/system/ping", {
        headers: { "X-Real-IP": "198.51.100.9", "X-Forwarded-Proto": "https" },
      }),
    );
    const headers = fetchMock.mock.calls[0]![1].headers as Headers;
    expect(headers.get("X-Forwarded-For")).toBe("198.51.100.9");
    expect(headers.get("X-Forwarded-Proto")).toBe("https");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
  });
});
