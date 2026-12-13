import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as uploadExamImage } from "@/app/api/admin/exam-media/images/route";
import { POST as importExam } from "@/app/api/admin/exams/import/route";
import { GET as listExams } from "@/app/api/admin/exams/route";
import { POST as uploadLrMedia } from "@/app/api/admin/lr-exercise-bank/media/[kind]/route";
import { POST as importLrExercises } from "@/app/api/admin/lr-exercise-bank/parts/[part]/imports/route";
import { POST as register } from "@/app/api/auth/register/route";
import { GET as readKnowledge } from "@/app/api/knowledge/[...segments]/route";
import {
  GET as readAvatar,
  PUT as uploadAvatar,
} from "@/app/api/profile/avatar/route";
import { backendFetch, postAuth } from "@/features/auth/server/backend";
import {
  setSessionCookie,
  type AuthSession,
} from "@/features/auth/server/session";
import { forwardFlashcards } from "@/features/flashcards/server/flashcards-proxy";
import { forwardAdminKnowledge } from "@/features/knowledge/server/admin-knowledge-proxy";
import { forwardLr } from "@/features/lr-exam/server/lr-proxy";
import { forwardPronunciationAssessment } from "@/features/pronunciation/server/pronunciation-proxy";
import { forwardAdminSpeaking } from "@/features/speaking/server/admin-speaking-proxy";
import { forwardSpeaking } from "@/features/speaking/server/speaking-proxy";
import { forwardAdminWriting } from "@/features/writing/server/admin-writing-proxy";
import { forwardWriting } from "@/features/writing/server/writing-proxy";

const origin = "http://localhost";
const attemptId = "12345678-1234-1234-1234-123456789012";

function requestFor(
  path: string,
  {
    method = "GET",
    role,
    json,
    multipart,
  }: {
    method?: "GET" | "POST" | "PUT";
    role?: AuthSession["role"];
    json?: Record<string, unknown>;
    multipart?: boolean;
  } = {},
) {
  const headers = new Headers({ Origin: origin });
  let body: BodyInit | undefined;
  if (multipart) {
    const form = new FormData();
    form.set(
      "file",
      new File(["test file"], "sample.png", { type: "image/png" }),
    );
    body = form;
  } else if (json) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(json);
  }
  const request = new NextRequest(`${origin}/api/${path}`, {
    method,
    headers,
    body,
  });
  if (role) {
    const response = new NextResponse();
    setSessionCookie(response, {
      accessToken: "test-access",
      refreshToken: "test-refresh",
      accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
      refreshTokenExpiresAtUtc: new Date(Date.now() + 120_000).toISOString(),
      user: {
        id: "user-1",
        displayName: "Test User",
        email: "test@example.com",
      },
      role,
      rememberMe: false,
    });
    request.cookies.set(
      "toeicmaster_session",
      response.cookies.get("toeicmaster_session")!.value,
    );
  }
  return request;
}

const admin = { role: "ADMIN" } as const;
const adminUpload = { ...admin, method: "POST", multipart: true } as const;

describe("BFF handler timeout selection", () => {
  beforeEach(() => {
    vi.stubEnv("API_BASE_URL", "http://api:8080");
    vi.stubEnv(
      "AUTH_SESSION_SECRET",
      Buffer.alloc(32, 7).toString("base64url"),
    );
    vi.stubEnv("TRUST_PROXY_HEADERS", undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it.each([
    [
      "registration",
      "upstream",
      () =>
        register(
          requestFor("auth/register", {
            method: "POST",
            json: {
              displayName: "Learner",
              email: "learner@example.com",
              password: "password123",
            },
          }),
        ),
    ],
    ["postAuth", "upstream", () => postAuth("login", {})],
    [
      "backendFetch",
      "upstream",
      () => backendFetch("/api/v1/profile", "test-access"),
    ],
    [
      "public Knowledge",
      "upstream",
      () =>
        readKnowledge(requestFor("knowledge/categories"), {
          params: Promise.resolve({ segments: ["categories"] }),
        }),
    ],
    [
      "saved Knowledge",
      "upstream",
      () =>
        readKnowledge(requestFor("knowledge/saved", { role: "USER" }), {
          params: Promise.resolve({ segments: ["saved"] }),
        }),
    ],
    [
      "Listening and Reading",
      "upstream",
      () => forwardLr(requestFor("lr/exams/lr"), ["exams", "lr"], "GET"),
    ],
    [
      "Flashcards",
      "upstream",
      () => forwardFlashcards(requestFor("flashcards/decks"), ["decks"], "GET"),
    ],
    [
      "Writing",
      "upstream",
      () => forwardWriting(requestFor("writing/tests"), ["tests"], "GET"),
    ],
    [
      "admin Writing list",
      "upstream",
      () =>
        forwardAdminWriting(
          requestFor("admin/writing/exercises", admin),
          ["exercises"],
          "GET",
        ),
    ],
    [
      "admin Writing image",
      "upload",
      () =>
        forwardAdminWriting(
          requestFor("admin/writing/media/images", adminUpload),
          ["media", "images"],
          "POST",
        ),
    ],
    [
      "admin Knowledge list",
      "upstream",
      () =>
        forwardAdminKnowledge(
          requestFor("admin/knowledge/categories", admin),
          ["categories"],
          "GET",
        ),
    ],
    [
      "admin Knowledge image",
      "upload",
      () =>
        forwardAdminKnowledge(
          requestFor("admin/knowledge/media/images", adminUpload),
          ["media", "images"],
          "POST",
        ),
    ],
    [
      "Speaking list",
      "upstream",
      () => forwardSpeaking(requestFor("speaking/tests"), ["tests"], "GET"),
    ],
    [
      "Speaking recording",
      "upload",
      () =>
        forwardSpeaking(
          requestFor(`speaking/attempts/${attemptId}/recordings/1`, {
            method: "PUT",
            multipart: true,
          }),
          ["attempts", attemptId, "recordings", "1"],
          "PUT",
        ),
    ],
    [
      "admin Speaking list",
      "upstream",
      () =>
        forwardAdminSpeaking(
          requestFor("admin/speaking/exercises", admin),
          ["exercises"],
          "GET",
        ),
    ],
    [
      "admin Speaking image",
      "upload",
      () =>
        forwardAdminSpeaking(
          requestFor("admin/speaking/media/images", adminUpload),
          ["media", "images"],
          "POST",
        ),
    ],
    [
      "Pronunciation assessment",
      "upload",
      () =>
        forwardPronunciationAssessment(
          requestFor("pronunciation/assessments", {
            method: "POST",
            multipart: true,
          }),
        ),
    ],
    [
      "admin Exams list",
      "upstream",
      () => listExams(requestFor("admin/exams", admin)),
    ],
    [
      "admin Exams import with JSON",
      "upstream",
      () =>
        importExam(
          requestFor("admin/exams/import", {
            ...admin,
            method: "POST",
            json: {},
          }),
        ),
    ],
    [
      "admin Exams import with multipart",
      "upload",
      () => importExam(requestFor("admin/exams/import", adminUpload)),
    ],
    [
      "admin Exams image",
      "upload",
      () => uploadExamImage(requestFor("admin/exam-media/images", adminUpload)),
    ],
    [
      "admin LR media",
      "upload",
      () =>
        uploadLrMedia(
          requestFor("admin/lr-exercise-bank/media/image", adminUpload),
          {
            params: Promise.resolve({ kind: "image" }),
          },
        ),
    ],
    [
      "admin LR import",
      "upload",
      () =>
        importLrExercises(
          requestFor("admin/lr-exercise-bank/parts/1/imports", adminUpload),
          {
            params: Promise.resolve({ part: "1" }),
          },
        ),
    ],
    [
      "profile avatar read",
      "upstream",
      () => readAvatar(requestFor("profile/avatar", { role: "USER" })),
    ],
    [
      "profile avatar upload",
      "upload",
      () =>
        uploadAvatar(
          requestFor("profile/avatar", {
            role: "USER",
            method: "PUT",
            multipart: true,
          }),
        ),
    ],
  ] as const)(
    "%s uses the %s budget at the fetch boundary on each request",
    async (_name, budget, send) => {
      const timeout = vi.spyOn(AbortSignal, "timeout");
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockImplementation(() =>
          Promise.resolve(new Response(null, { status: 202 })),
        );
      vi.stubGlobal("fetch", fetchMock);

      for (const durations of [
        { upstream: 23_000, upload: 54_000 },
        { upstream: 34_000, upload: 78_000 },
      ]) {
        vi.stubEnv("API_UPSTREAM_TIMEOUT_MS", String(durations.upstream));
        vi.stubEnv("API_UPLOAD_TIMEOUT_MS", String(durations.upload));
        const timer = new AbortController();
        timeout.mockClear().mockReturnValue(timer.signal);
        fetchMock.mockClear();

        expect((await send()).status).toBe(202);
        expect(timeout).toHaveBeenCalledExactlyOnceWith(durations[budget]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const signal = fetchMock.mock.calls[0]?.[1]?.signal;
        expect(signal?.aborted).toBe(false);
        const reason = new DOMException(
          "Simulated upstream timeout",
          "TimeoutError",
        );
        timer.abort(reason);
        expect(signal?.reason).toBe(reason);
      }
    },
  );
});
