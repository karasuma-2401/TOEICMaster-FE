import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  setSessionCookie,
  type AuthSession,
} from "@/features/auth/server/session";
import { GET as getLogs } from "./logs/route";
import { GET as getSummary } from "./summary/route";
import { GET as getDailyTrend } from "./trends/daily/route";

const routes = [
  { path: "summary", handler: getSummary },
  { path: "trends/daily", handler: getDailyTrend },
  { path: "logs", handler: getLogs },
];

const fetchUpstream = vi.fn<typeof fetch>();

function makeCookie(role: AuthSession["role"]) {
  const response = NextResponse.next();
  setSessionCookie(response, {
    role,
    accessToken: "test-access-token",
    accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    refreshToken: "test-refresh-token",
    refreshTokenExpiresAtUtc: new Date(Date.now() + 300_000).toISOString(),
    user: { id: "user-1", displayName: "Test User", email: "user@example.com" },
    rememberMe: false,
  });
  return response.cookies.get("toeicmaster_session")?.value;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchUpstream.mockReset());
  vi.stubEnv("AUTH_SESSION_SECRET", Buffer.alloc(32, 7).toString("base64url"));
  vi.stubEnv("API_BASE_URL", "http://api:8080");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe.each(routes)("GET /api/admin/ai-costs/$path", ({ path, handler }) => {
  const search =
    "?fromUtc=2026-11-01T00%3A00%3A00Z&toUtc=2026-11-29T00%3A00%3A00Z&provider=Gemini&feature=WritingEvaluation&status=Failed&model=Gemini%20%2B%20Azure&page=2&pageSize=10";
  const request = (role?: AuthSession["role"]) =>
    new NextRequest(`http://localhost/api/admin/ai-costs/${path}${search}`, {
      headers: role
        ? { cookie: `toeicmaster_session=${makeCookie(role)}` }
        : {},
    });

  it.each([
    { role: undefined, status: 401 },
    { role: "USER", status: 403 },
  ] as const)(
    "returns $status for role $role without calling upstream",
    async ({ role, status }) => {
      expect((await handler(request(role))).status).toBe(status);
      expect(fetchUpstream).not.toHaveBeenCalled();
    },
  );

  it("returns 200 to an admin and forwards the full query verbatim", async () => {
    fetchUpstream.mockResolvedValueOnce(Response.json({ ok: true }));
    const response = await handler(request("ADMIN"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(fetchUpstream).toHaveBeenCalledExactlyOnceWith(
      new URL(`http://api:8080/api/v1/admin/ai-costs/${path}${search}`),
      expect.objectContaining({
        method: "GET",
        headers: new Headers({
          Accept: "application/json",
          Authorization: "Bearer test-access-token",
        }),
      }),
    );
  });
});
