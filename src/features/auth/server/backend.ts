import { NextRequest, NextResponse } from "next/server";
import {
  extractForwardedClientHeaders,
  readBoundedJson,
} from "@/shared/server/bff-proxy";
import type { AuthenticatedUser, AuthSession } from "./session";

const AUTH_BODY_MAX_BYTES = 16 * 1024;
const AUTH_UPSTREAM_TIMEOUT_MS = 15_000;

type Errors = Record<string, string[]>;
type SessionRole = "USER" | "ADMIN";

export function problem(status: number, title: string, errors?: Errors) {
  return NextResponse.json(
    { title, status, ...(errors ? { errors } : {}) },
    {
      status,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "no-store",
      },
    },
  );
}

export function rateLimited(response: Response) {
  const retryAfter = response.headers.get("retry-after");
  return NextResponse.json(
    {
      title: "Too many requests. Please try again later.",
      status: 429,
    },
    {
      status: 429,
      headers: {
        "Content-Type": "application/problem+json",
        "Cache-Control": "no-store",
        ...(retryAfter ? { "Retry-After": retryAfter } : {}),
      },
    },
  );
}

export function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.origin === new URL(request.url).origin) return true;
  const host = request.headers.get("host");
  const protocol =
    request.headers.get("x-forwarded-proto") ??
    new URL(request.url).protocol.slice(0, -1);
  return (
    parsed.host === host?.toLowerCase() && parsed.protocol === `${protocol}:`
  );
}

export type ReadBoundedBodyResult =
  | { ok: true; data: Record<string, unknown> }
  | { ok: false; response?: NextResponse };

export async function readBoundedBody(
  request: NextRequest,
  maxBytes = AUTH_BODY_MAX_BYTES,
): Promise<ReadBoundedBodyResult> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return { ok: false };
  }
  const parsed = await readBoundedJson(request, maxBytes, {
    oversizeMessage: "Request payload exceeds the size limit.",
  });
  if (!parsed.ok) {
    return parsed.response.status === 413
      ? { ok: false, response: parsed.response }
      : { ok: false };
  }
  const value = parsed.data;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false };
  }
  return { ok: true, data: value as Record<string, unknown> };
}

export async function readBody(
  request: NextRequest,
): Promise<Record<string, unknown> | null> {
  const result = await readBoundedBody(request);
  return result.ok ? result.data : null;
}

export async function postAuth(
  action: string,
  body: object,
  request?: Request,
): Promise<Response> {
  const base = new URL(process.env.API_BASE_URL ?? "http://localhost:5287");
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new Error("Invalid API_BASE_URL");
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(request ? extractForwardedClientHeaders(request) : {}),
  };
  const options: RequestInit = {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(AUTH_UPSTREAM_TIMEOUT_MS),
  };
  const versioned = await fetch(
    new URL(`/api/v1/auth/${action}`, base),
    options,
  );
  if (versioned.status !== 404) return versioned;
  return fetch(new URL(`/api/auth/${action}`, base), options);
}

export async function backendFetch(
  path: string,
  accessToken: string,
  init: RequestInit = {},
  request?: Request,
): Promise<Response> {
  const base = new URL(process.env.API_BASE_URL ?? "http://localhost:5287");
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new Error("Invalid API_BASE_URL");
  const headers = new Headers(init.headers);
  if (request) {
    for (const [key, value] of Object.entries(
      extractForwardedClientHeaders(request),
    )) {
      headers.set(key, value);
    }
  }
  headers.set("Accept", headers.get("Accept") ?? "application/json");
  headers.set("Authorization", `Bearer ${accessToken}`);
  return fetch(new URL(path, base), {
    ...init,
    headers,
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(AUTH_UPSTREAM_TIMEOUT_MS),
  });
}

export async function upstreamProblem(
  response: Response,
  status: number,
  title: string,
) {
  const body: unknown = await response.json().catch(() => null);
  let errors: Errors | undefined;
  if (status === 400 && body && typeof body === "object" && "errors" in body) {
    const candidate = body.errors;
    if (
      candidate &&
      typeof candidate === "object" &&
      !Array.isArray(candidate)
    ) {
      errors = Object.fromEntries(
        Object.entries(candidate).filter(
          ([, messages]) =>
            Array.isArray(messages) &&
            messages.every((message) => typeof message === "string"),
        ),
      );
    }
  }
  return problem(status, title, errors);
}

export async function authenticationResult(
  response: Response,
  rememberMe: boolean,
): Promise<AuthSession> {
  const body: unknown = await response.json();
  if (!body || typeof body !== "object")
    throw new Error("Invalid auth response");
  const value = body as Record<string, unknown>;
  const user = value.user as Record<string, unknown> | undefined;
  if (
    value.tokenType !== "Bearer" ||
    typeof value.accessToken !== "string" ||
    !value.accessToken ||
    typeof value.refreshToken !== "string" ||
    !value.refreshToken ||
    typeof value.accessTokenExpiresAtUtc !== "string" ||
    !Number.isFinite(Date.parse(value.accessTokenExpiresAtUtc)) ||
    typeof value.refreshTokenExpiresAtUtc !== "string" ||
    Date.parse(value.refreshTokenExpiresAtUtc) <= Date.now() ||
    !user ||
    typeof user.id !== "string" ||
    !user.id ||
    typeof user.displayName !== "string" ||
    typeof user.email !== "string" ||
    (user.role !== "USER" && user.role !== "ADMIN")
  )
    throw new Error("Invalid auth response");
  const authenticatedUser: AuthenticatedUser = {
    id: user.id,
    displayName: user.displayName,
    email: user.email,
  };
  return {
    accessToken: value.accessToken,
    accessTokenExpiresAtUtc: value.accessTokenExpiresAtUtc,
    refreshToken: value.refreshToken,
    refreshTokenExpiresAtUtc: value.refreshTokenExpiresAtUtc,
    user: authenticatedUser,
    role: user.role as SessionRole,
    rememberMe,
  };
}

export function success(session: AuthSession) {
  return NextResponse.json(
    { user: { ...session.user, role: session.role } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
