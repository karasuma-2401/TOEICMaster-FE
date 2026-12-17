// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WritingPracticeLibrary } from "./writing-practice-library";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  list: vi.fn(),
  start: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock("@/features/auth/api", () => ({ getSession: mocks.getSession }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("./writing-header", () => ({
  WritingHeader: () => <header>Writing</header>,
}));
vi.mock("@/features/writing/attempt-api", () => ({
  getWritingHistory: vi.fn().mockResolvedValue([]),
  getWritingPracticeExercises: mocks.list,
  startWritingPractice: mocks.start,
}));

describe("WritingPracticeLibrary", () => {
  afterEach(cleanup);
  it("starts an individual published exercise and opens its attempt", async () => {
    mocks.list.mockResolvedValue({
      items: [
        {
          id: "exercise-1",
          part: 2,
          code: "WP2-1",
          topic: "Work",
          difficulty: "EASY",
        },
      ],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
    });
    mocks.getSession.mockResolvedValue({ status: "authenticated" });
    mocks.start.mockResolvedValue({ id: "attempt-1" });

    render(<WritingPracticeLibrary part={2} />);
    fireEvent.click(await screen.findByRole("button", { name: /Writing/i }));

    await waitFor(() => expect(mocks.start).toHaveBeenCalledWith("exercise-1"));
    expect(mocks.push).toHaveBeenCalledWith("/writing/attempts/attempt-1");
  });

  it("opens a sign-in dialog with the selected exercise as the return URL", async () => {
    mocks.start.mockClear();
    mocks.getSession.mockResolvedValue({ status: "guest" });
    mocks.list.mockResolvedValue({
      items: [
        {
          id: "exercise-2",
          part: 2,
          code: "WP2-2",
          topic: "Work",
          difficulty: "EASY",
        },
      ],
      pageNumber: 1,
      pageSize: 20,
      totalCount: 1,
    });
    render(<WritingPracticeLibrary part={2} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "Practice Writing" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Sign in to continue" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login?next=%2Fwriting%2Fpractice%2F2%2Fexercise-2",
    );
    expect(mocks.start).not.toHaveBeenCalled();
  });
});
