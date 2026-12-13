import { NextRequest, NextResponse } from "next/server";
import {
  backendFetch,
  problem,
  sameOrigin,
} from "@/features/auth/server/backend";
import {
  readBoundedBody,
  readMultipartStream,
} from "@/shared/server/bff-proxy";
import { sessionCookie } from "@/features/auth/server/session";
import { getUploadTimeoutMs } from "@/shared/server/upstream-timeout";

type AdminExamMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

function upstreamResponse(response: Response) {
  if (response.status === 204)
    return new NextResponse(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });

  const headers = new Headers({ "Cache-Control": "no-store" });
  const contentType = response.headers.get("content-type");
  const contentDisposition = response.headers.get("content-disposition");
  const retryAfter = response.headers.get("retry-after");
  if (contentType) headers.set("Content-Type", contentType);
  if (contentDisposition)
    headers.set("Content-Disposition", contentDisposition);
  if (retryAfter) headers.set("Retry-After", retryAfter);
  return new NextResponse(response.body, { status: response.status, headers });
}

export async function forwardAdminExamRequest(
  request: NextRequest,
  path: string,
  method: AdminExamMethod,
  maximumMultipartBytes?: number,
) {
  if (method !== "GET" && !sameOrigin(request))
    return problem(403, "Invalid request.");

  const session = sessionCookie(request);
  if (!session || Date.parse(session.refreshTokenExpiresAtUtc) <= Date.now())
    return problem(401, "Invalid or expired session.");

  if (session.role !== "ADMIN")
    return problem(403, "You do not have permission to access this feature.");

  const init: RequestInit = { method };
  if (method !== "GET" && method !== "DELETE") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.startsWith("application/json")) {
      const limited = await readBoundedBody(
        request,
        maximumMultipartBytes ?? 10 * 1024 * 1024,
      ).catch(() => null);
      if (!limited) return problem(400, "Invalid request data.");
      if (limited instanceof Response) return limited;
      let body: unknown;
      try {
        body = JSON.parse(new TextDecoder().decode(limited.body));
      } catch {
        return problem(400, "Invalid request data.");
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return problem(400, "Invalid request data.");
      init.headers = { "Content-Type": "application/json" };
      init.body = JSON.stringify(body);
    } else if (contentType.startsWith("multipart/form-data")) {
      try {
        const limited = await readMultipartStream(
          request,
          maximumMultipartBytes ?? 10 * 1024 * 1024 + 128 * 1024,
        );
        if (limited instanceof Response) return limited;
        init.headers = { "Content-Type": limited.contentType };
        init.body = limited.body;
        init.signal = AbortSignal.timeout(getUploadTimeoutMs());
      } catch {
        return problem(400, "Invalid file data.");
      }
    } else {
      return problem(400, "Invalid request data.");
    }
  }

  try {
    return upstreamResponse(
      await backendFetch(path, session.accessToken, init),
    );
  } catch {
    return problem(502, "Service unavailable. Please try again later.");
  }
}
