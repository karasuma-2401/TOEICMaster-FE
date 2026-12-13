import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProfile } from "@/features/user/api";
import {
  exerciseDtoToQuestion,
  fromApiDifficulty,
  listWritingExercises,
  testDtoToAdminTest,
  toApiDifficulty,
  type WritingExerciseDto,
  type WritingTestDto,
} from "./admin-api";

describe("Admin Writing API Client", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps difficulties back and forth", () => {
    expect(toApiDifficulty("Easy")).toBe("EASY");
    expect(toApiDifficulty("Medium")).toBe("MEDIUM");
    expect(toApiDifficulty("Hard")).toBe("HARD");

    expect(fromApiDifficulty("EASY")).toBe("Easy");
    expect(fromApiDifficulty("MEDIUM")).toBe("Medium");
    expect(fromApiDifficulty("HARD")).toBe("Hard");
  });

  it("converts WritingExerciseDto to AdminWritingQuestion correctly", () => {
    const dto: WritingExerciseDto = {
      id: "ex-1",
      part: 1,
      code: "WP1-001",
      topic: "Work",
      difficulty: "EASY",
      status: "PUBLISHED",
      rubricNotes: "rubric",
      modelAnswer: "model",
      imageAssetId: "img-123",
      imageAlt: "alt text",
      keywordOne: "write",
      keywordTwo: "report",
      sender: null,
      recipient: null,
      subject: null,
      emailBody: null,
      directions: null,
      prompt: null,
      minimumWordCount: null,
      outline: null,
      version: 1,
      createdAtUtc: "2026-10-31T12:00:00Z",
      updatedAtUtc: "2026-10-31T12:00:00Z",
    };

    const question = exerciseDtoToQuestion(dto);
    expect(question.id).toBe("ex-1");
    expect(question.code).toBe("WP1-001");
    expect(question.part).toBe(1);
    if (question.part === 1) {
      expect(question.keywordOne).toBe("write");
      expect(question.keywordTwo).toBe("report");
      expect(question.imageAssetId).toBe("img-123");
    }
  });

  it("converts WritingTestDto to AdminWritingTest correctly", () => {
    const dto: WritingTestDto = {
      id: "test-1",
      code: "WRT-2026-01",
      title: "Test 1",
      description: "Description",
      status: "PUBLISHED",
      version: 2,
      createdAtUtc: "2026-10-31T12:00:00Z",
      updatedAtUtc: "2026-10-31T12:00:00Z",
      publishedAtUtc: "2026-10-31T12:00:00Z",
      questions: [
        {
          id: "q1",
          exerciseId: "ex-p1",
          part: 1,
          sequenceNumber: 1,
          snapshotJson: null,
        },
        {
          id: "q2",
          exerciseId: "ex-p2",
          part: 2,
          sequenceNumber: 1,
          snapshotJson: null,
        },
        {
          id: "q3",
          exerciseId: "ex-p3",
          part: 3,
          sequenceNumber: 1,
          snapshotJson: null,
        },
      ],
    };

    const adminTest = testDtoToAdminTest(dto);
    expect(adminTest.id).toBe("test-1");
    expect(adminTest.code).toBe("WRT-2026-01");
    expect(adminTest.questionIds[1]).toEqual(["ex-p1"]);
    expect(adminTest.questionIds[2]).toEqual(["ex-p2"]);
    expect(adminTest.questionIds[3]).toEqual(["ex-p3"]);
    expect(adminTest.version).toBe(2);
  });

  it("calls listWritingExercises with query parameters", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [],
          pageNumber: 1,
          pageSize: 10,
          totalCount: 0,
          totalPages: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const result = await listWritingExercises({
      part: 1,
      query: "email",
      difficulty: "EASY",
      status: "PUBLISHED",
      pageNumber: 1,
      pageSize: 10,
    });

    expect(result.items).toEqual([]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/admin/writing/exercises?"),
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("shares one refresh for concurrent writing requests without Web Locks", async () => {
    vi.stubGlobal("navigator", {});
    const started = Promise.withResolvers<void>();
    const refresh = Promise.withResolvers<void>();
    const refreshCalls = vi.fn(async () => {
      started.resolve();
      await refresh.promise;
      return Response.json({
        user: {
          id: "user-1",
          email: "learner@example.test",
          displayName: "Learner",
        },
      });
    });
    let refreshed = false;
    vi.mocked(fetch).mockImplementation(async (url) => {
      if (url === "/api/auth/refresh") {
        const response = await refreshCalls();
        refreshed = true;
        return response;
      }
      return refreshed
        ? Response.json({ items: [] })
        : new Response(null, { status: 401 });
    });

    const first = listWritingExercises({ part: 1 });
    const second = listWritingExercises({ part: 2 });
    await started.promise;
    refresh.resolve();

    await expect(Promise.all([first, second])).resolves.toEqual([
      { items: [] },
      { items: [] },
    ]);
    expect(refreshCalls).toHaveBeenCalledOnce();
  });

  it("retries Writing and Profile requests after one shared refresh without Web Locks", async () => {
    vi.stubGlobal("navigator", { locks: undefined });
    const user = {
      id: "user-1",
      email: "learner@example.test",
      displayName: "Learner",
    };
    const writingPath = "/api/admin/writing/exercises?part=1";
    const profilePath = "/api/profile";
    const refreshPath = "/api/auth/refresh";
    const refresh = Promise.withResolvers<void>();
    let rotated = false;
    const fetchMock = vi.mocked(fetch).mockImplementation(async (path) => {
      if (path === refreshPath) {
        await refresh.promise;
        rotated = true;
        return Response.json({ user });
      }
      if (path === writingPath || path === profilePath) {
        if (!rotated) return new Response(null, { status: 401 });
        return Response.json(
          path === writingPath ? { items: [] } : { ...user, avatarUrl: null },
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    const pending = Promise.all([
      listWritingExercises({ part: 1 }),
      getProfile(),
    ]);
    await vi.waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        refreshPath,
        expect.objectContaining({ method: "POST" }),
      ),
    );
    refresh.resolve();

    await expect(pending).resolves.toMatchObject([{ items: [] }, user]);
    const requests = fetchMock.mock.calls.map(([path]) => path);
    expect(requests.filter((path) => path === refreshPath)).toHaveLength(1);
    expect(requests.filter((path) => path === writingPath)).toHaveLength(2);
    expect(requests.filter((path) => path === profilePath)).toHaveLength(2);
  });
});
