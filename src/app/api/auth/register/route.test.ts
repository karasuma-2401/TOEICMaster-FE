import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

beforeEach(() => {
  vi.stubEnv("TRUST_PROXY_HEADERS", undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function registrationRequest(
  body: unknown,
  origin = "http://localhost",
  url = "http://localhost/api/auth/register",
) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
    },
    body: JSON.stringify(body),
  });
}

describe("registration proxy", () => {
  it("enforces the forwarded host rather than the internal Host", async () => {
    vi.stubEnv("API_BASE_URL", "http://api:8080");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const body = {
      displayName: "Learner",
      email: "learner@example.com",
      password: "password123",
    };
    const send = (origin: string) => {
      const request = registrationRequest(
        body,
        origin,
        "http://127.0.0.1:3000/api/auth/register",
      );
      request.headers.set("Host", "internal.local:3000");
      request.headers.set("X-Forwarded-Host", "app.example.test");
      request.headers.set("X-Forwarded-Proto", "https");
      return POST(request);
    };

    expect((await send("https://app.example.test")).status).toBe(202);
    expect((await send("https://internal.local:3000")).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([
    { host: "localhost:3000", protocol: "http" },
    { host: "app.example.test", protocol: "https" },
  ])(
    "registers through the public origin $protocol://$host",
    async ({ host, protocol }) => {
      vi.stubEnv("API_BASE_URL", "http://api:8080");
      const fetchMock = vi
        .fn()
        .mockResolvedValue(new Response(null, { status: 202 }));
      vi.stubGlobal("fetch", fetchMock);
      const body = {
        displayName: "Learner",
        email: "learner@example.com",
        password: "password123",
      };
      const request = registrationRequest(
        body,
        `${protocol}://${host}`,
        "http://127.0.0.1:3000/api/auth/register",
      );
      request.headers.set("Host", host);
      if (protocol === "https") {
        request.headers.set("X-Forwarded-Proto", protocol);
      }

      expect((await POST(request)).status).toBe(202);
      expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
        new URL("http://api:8080/api/v1/auth/register"),
        expect.objectContaining({ method: "POST", body: JSON.stringify(body) }),
      );
    },
  );

  it("forwards client IP headers through the shared BFF boundary", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const request = registrationRequest({
      displayName: "Learner",
      email: "learner@example.com",
      password: "password123",
    });
    request.headers.set("X-Real-IP", "198.51.100.10");
    request.headers.set("X-Forwarded-Proto", "https");

    expect((await POST(request)).status).toBe(202);
    const headers = fetchMock.mock.calls[0]![1].headers as Headers;
    expect(headers.get("X-Forwarded-For")).toBe("198.51.100.10");
    expect(headers.get("X-Forwarded-Proto")).toBe("https");
  });

  it("validates browser input before contacting the backend", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      registrationRequest({ displayName: "", email: "bad", password: "short" }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      errors: {
        DisplayName: expect.any(Array),
        Email: expect.any(Array),
        Password: expect.any(Array),
      },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards only the normalized backend contract", async () => {
    vi.stubEnv("API_BASE_URL", "http://api:8080");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      registrationRequest({
        displayName: "  Linh  ",
        email: "  linh@example.com  ",
        password: " password ",
        confirmPassword: "password",
      }),
    );

    expect(response.status).toBe(202);
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "http://api:8080/api/v1/auth/register",
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({
        displayName: "Linh",
        email: "linh@example.com",
        password: " password ",
      }),
    });
  });

  it("maps upstream validation and duplicate-email responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          Response.json(
            { errors: { Email: ["Invalid email address."] } },
            { status: 400 },
          ),
        )
        .mockResolvedValueOnce(new Response(null, { status: 409 })),
    );
    const request = {
      displayName: "Linh",
      email: "linh@example.com",
      password: "password",
    };

    const validation = await POST(registrationRequest(request));
    expect(validation.status).toBe(400);
    expect(await validation.json()).toMatchObject({
      errors: { Email: ["Invalid email address."] },
    });

    const conflict = await POST(registrationRequest(request));
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      title: "This email is already in use.",
    });
  });

  it("does not expose unexpected upstream errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("sensitive database error")),
    );

    const response = await POST(
      registrationRequest({
        displayName: "Linh",
        email: "linh@example.com",
        password: "password",
      }),
    );

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("sensitive");
  });

  it("preserves the backend retry interval when registration is rate limited", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(null, { status: 429, headers: { "Retry-After": "42" } }),
        ),
    );

    const response = await POST(
      registrationRequest({
        displayName: "Linh",
        email: "linh@example.com",
        password: "password",
      }),
    );

    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("42");
  });
  it("passes through 504 upstream timeout as 504", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        return Promise.reject(new DOMException("Timeout", "TimeoutError"));
      }),
    );

    const response = await POST(
      registrationRequest({
        displayName: "Linh",
        email: "linh@example.com",
        password: "password",
      }),
    );

    expect(response.status).toBe(504);
  });

  it("preserves 403 on cross-origin POST requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const request = new NextRequest("http://127.0.0.1:3000/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example",
        Host: "app.example.test",
        "X-Forwarded-Proto": "https",
      },
      body: JSON.stringify({
        displayName: "Linh",
        email: "linh@example.com",
        password: "password",
      }),
    });

    const response = await POST(request);

    expect(response.status).toBe(403);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      title: "Invalid request.",
      status: 403,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves 503 when API_BASE_URL is unavailable", async () => {
    vi.stubEnv("API_BASE_URL", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(
      registrationRequest({
        displayName: "Linh",
        email: "linh@example.com",
        password: "password",
      }),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toMatchObject({
      title: "The service is temporarily unavailable.",
      status: 503,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("cancels oversized chunked registration payloads with 413", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const cancel = vi.fn(() => Promise.resolve());
    const chunk = new Uint8Array(10_000).fill(97);
    const chunks = [chunk, chunk];
    const body = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          const next = chunks.shift();
          if (next) controller.enqueue(next);
          else controller.close();
        },
        cancel,
      },
      { highWaterMark: 0 },
    );

    const request = new NextRequest("http://localhost/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost",
      },
      body,
    });

    const response = await POST(request);
    expect(response.status).toBe(413);
    expect(response.headers.get("content-type")).toBe(
      "application/problem+json",
    );
    expect(cancel).toHaveBeenCalledOnce();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
