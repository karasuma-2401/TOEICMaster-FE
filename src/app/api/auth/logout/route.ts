import { NextRequest, NextResponse } from "next/server";
import {
  postAuth,
  problem,
  rateLimited,
  sameOrigin,
} from "@/features/auth/server/backend";
import { forgetRefreshRotation } from "@/features/auth/server/refresh-coordination";
import {
  clearSessionCookie,
  sessionCookie,
} from "@/features/auth/server/session";

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return problem(403, "Invalid request.");
  const current = sessionCookie(request);
  if (current) {
    try {
      const upstream = await postAuth(
        "logout",
        {
          refreshToken: current.refreshToken,
        },
        request,
      );
      if (upstream.status === 429) return rateLimited(upstream);
      if (upstream.status !== 204) throw new Error("Unexpected logout status");
      forgetRefreshRotation(current.refreshToken);
    } catch {
      return problem(502, "Unable to sign out. Please try again.");
    }
  }
  const response = new NextResponse(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
  clearSessionCookie(response);
  return response;
}
