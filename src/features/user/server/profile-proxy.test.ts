import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  setSessionCookie,
  type AuthSession,
} from "@/features/auth/server/session";
import { forward } from "./profile-proxy";

function cookie() {
  const response = NextResponse.next();
  const session: AuthSession = {
    accessToken: "access-token",
    accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    refreshToken: "refresh-token",
    refreshTokenExpiresAtUtc: new Date(Date.now() + 3_600_000).toISOString(),
    user: { id: "user-1", displayName: "Linh", email: "linh@example.com" },
    role: "USER",
    rememberMe: false,
  };
  setSessionCookie(response, session);
  return response.headers.get("set-cookie")!.split(";")[0];
}

function request(
  path = "/api/profile",
  sessionCookie = cookie(),
  method = "GET",
) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: {
      ...(sessionCookie ? { Cookie: sessionCookie } : {}),
      ...(method === "GET" ? {} : { Origin: "http://localhost" }),
    },
  });
}

beforeEach(() => {
  vi.stubEnv("AUTH_SESSION_SECRET", Buffer.alloc(32, 7).toString("base64url"));
  vi.stubEnv("API_BASE_URL", "http://backend:5287");
  vi.stubEnv("TRUST_PROXY_HEADERS", undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("profile BFF", () => {
  it("forwards with the session Bearer token and preserves JSON response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ id: "user-1" }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await forward(request(), "/api/v1/profile", {
      method: "GET",
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "user-1" });
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(String(url)).toBe("http://backend:5287/api/v1/profile");
    expect(options.cache).toBe("no-store");
    expect(new Headers(options.headers).get("authorization")).toBe(
      "Bearer access-token",
    );
  });

  it("rejects guests without contacting the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await forward(
      request("/api/profile", ""),
      "/api/v1/profile",
      { method: "GET" },
    );
    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves 204 and private image responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 204 }))
        .mockResolvedValueOnce(
          new Response("image", {
            status: 200,
            headers: { "Content-Type": "image/png" },
          }),
        ),
    );
    const changed = await forward(
      request("/api/profile/password", cookie(), "PUT"),
      "/api/v1/profile/password",
      { method: "PUT" },
    );
    expect(changed.status).toBe(204);
    const image = await forward(request(), "/api/v1/profile/avatar", {
      method: "GET",
    });
    expect(image.headers.get("Content-Type")).toBe("image/png");
    expect(image.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await image.text()).toBe("image");
  });

  it("blocks cross-origin write requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const crossOrigin = new NextRequest("http://localhost/api/profile", {
      method: "PUT",
      headers: { Cookie: cookie(), Origin: "http://evil.example" },
    });
    const response = await forward(crossOrigin, "/api/v1/profile", {
      method: "PUT",
    });
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("enforces the public proxy origin on profile writes", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    const sessionCookie = cookie();
    const send = (origin: string) =>
      forward(
        new NextRequest("http://127.0.0.1:3000/api/profile/password", {
          method: "PUT",
          headers: {
            cookie: sessionCookie,
            host: "internal.local:3000",
            origin,
            "x-forwarded-host": "app.example.test",
            "x-forwarded-proto": "https",
          },
        }),
        "/api/v1/profile/password",
        { method: "PUT" },
      );

    expect((await send("https://app.example.test")).status).toBe(204);
    expect((await send("https://other.example.test")).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.pathname).toBe("/api/v1/profile/password");
    expect(new Headers(options.headers).get("authorization")).toBe(
      "Bearer access-token",
    );
  });

  it("forwards validated X-Forwarded-For and X-Forwarded-Proto headers upstream", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ id: "user-1" }));
    vi.stubGlobal("fetch", fetchMock);

    const req = new NextRequest("http://localhost/api/profile", {
      method: "GET",
      headers: {
        Cookie: cookie(),
        "X-Real-IP": "198.51.100.77",
        "X-Forwarded-Proto": "https",
      },
    });
    const res = await forward(req, "/api/v1/profile", { method: "GET" });
    expect(res.status).toBe(200);
    const sentHeaders = new Headers(
      (fetchMock.mock.calls[0]![1] as RequestInit).headers,
    );
    expect(sentHeaders.get("x-forwarded-for")).toBe("198.51.100.77");
    expect(sentHeaders.get("x-forwarded-proto")).toBe("https");
  });
});
