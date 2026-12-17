// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: ComponentProps<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/features/user/components/user-menu", () => ({
  UserMenu: () => <div data-testid="user-menu" />,
}));

vi.mock("@/features/lr-exam/api", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/lr-exam/api")>();
  return {
    ...actual,
    getLrPracticeDetail: vi.fn(),
    submitLrPractice: vi.fn(),
  };
});

import {
  getLrPracticeDetail,
  LrApiError,
  submitLrPractice,
} from "@/features/lr-exam/api";
import { ListeningReadingPracticeDetail } from "./listening-reading-practice-detail";

const mockedGetDetail = vi.mocked(getLrPracticeDetail);
const mockedSubmit = vi.mocked(submitLrPractice);

describe("ListeningReadingPracticeDetail", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("keeps Part 1 options audio-only until grading reveals the transcript in the review", async () => {
    mockedGetDetail.mockResolvedValue({
      id: "photo-1",
      part: 1,
      kind: "single",
      code: "P1-001",
      topic: "Photographs",
      difficulty: null,
      context: "Photo session transcript",
      audioUrl: "/photo.mp3",
      imageUrl: "/photo.jpg",
      questions: [
        {
          id: "q-1",
          ordinal: 1,
          code: null,
          prompt: null,
          optionA: "A person is sitting.",
          optionB: "A person is running.",
          optionC: "A person is cooking.",
          optionD: "A person is driving.",
        },
      ],
    });
    mockedSubmit.mockResolvedValue({
      itemId: "photo-1",
      totalQuestions: 1,
      correctCount: 1,
      incorrectCount: 0,
      questions: [
        {
          questionId: "q-1",
          ordinal: 1,
          selectedKey: "A",
          correctKey: "A",
          isCorrect: true,
          translation: null,
          explanation: "The person is seated.",
        },
      ],
    });

    render(
      <ListeningReadingPracticeDetail
        skill="listening"
        part="1"
        itemId="photo-1"
      />,
    );

    const firstOption = await screen.findByRole("radio", { name: "A." });
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(
      screen.getByRole("heading", { name: "Listening Audio" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("A person is sitting.")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Photo session transcript"),
    ).not.toBeInTheDocument();

    fireEvent.click(firstOption);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    const transcript = await screen.findByRole("heading", {
      name: "Transcript",
    });
    const review = within(transcript.parentElement!);
    expect(review.getByText(/A person is sitting/)).toBeInTheDocument();
    expect(review.getByText("Photo session transcript")).toBeInTheDocument();
    expect(screen.getByText("The person is seated.")).toBeInTheDocument();
    expect(firstOption).toBeDisabled();
  });

  it("links to /login?next=... when submitting without authentication returns 401", async () => {
    mockedGetDetail.mockResolvedValue({
      id: "item-1",
      part: 5,
      kind: "single",
      code: "P5-001",
      topic: "Grammar",
      difficulty: null,
      context: null,
      audioUrl: null,
      imageUrl: null,
      questions: [
        {
          id: "q-1",
          ordinal: 1,
          code: null,
          prompt: "Sample question",
          optionA: "Option A",
          optionB: "Option B",
          optionC: null,
          optionD: null,
        },
      ],
    });
    mockedSubmit.mockRejectedValue(
      new LrApiError(401, "Your session has expired. Please sign in again."),
    );

    render(
      <ListeningReadingPracticeDetail
        skill="reading"
        part="5"
        itemId="item-1"
      />,
    );

    expect(await screen.findByText("Sample question")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Submit" }));

    const loginLink = await screen.findByRole("link", {
      name: /Sign in now/i,
    });
    await waitFor(() => {
      expect(loginLink).toHaveAttribute(
        "href",
        "/login?next=%2Freading%2Fpractice%2F5%2Fitem-1",
      );
    });
  });

  it("uses WCAG AA --tm-* semantic tokens instead of slate-400/500 or bg-blue-600", async () => {
    mockedGetDetail.mockResolvedValue({
      id: "item-1",
      part: 5,
      kind: "single",
      code: "P5-001",
      topic: "Grammar",
      difficulty: null,
      context: null,
      audioUrl: null,
      imageUrl: null,
      questions: [
        {
          id: "q-1",
          ordinal: 1,
          code: "Q1",
          prompt: "Sample question",
          optionA: "Option A",
          optionB: "Option B",
          optionC: null,
          optionD: null,
        },
      ],
    });

    const { container } = render(
      <ListeningReadingPracticeDetail
        skill="reading"
        part="5"
        itemId="item-1"
      />,
    );

    expect(await screen.findByText("Sample question")).toBeInTheDocument();
    const submitBtn = screen.getByRole("button", { name: "Submit" });
    expect(submitBtn.className).toContain("bg-[var(--tm-brand)]");
    expect(container.innerHTML).not.toContain("text-slate-400");
    expect(container.innerHTML).not.toContain("text-slate-500");
    expect(container.innerHTML).not.toContain("bg-blue-600");
  });

  it("renders a plain-text Part 7 rate sheet and email as separate documents", async () => {
    mockedGetDetail.mockResolvedValue({
      id: "item-7",
      part: 7,
      kind: "group",
      code: "P7-001",
      topic: "Vehicle rental",
      difficulty: null,
      context: [
        "Airport Car Service",
        "Please call our office to book a vehicle.",
        "FEES",
        "Vehicle Type Per Hour Per Hour Per Day",
        "(in the city) (outside of the city)",
        "Van (seats 8) $25 $40 $100",
        "",
        "From: Visitor",
        "Subject: Booking",
        "Can I rent a van on Tuesday?",
        "",
        "Please confirm the booking.",
      ].join("\r\n"),
      audioUrl: null,
      imageUrl: null,
      questions: [],
    });

    render(
      <ListeningReadingPracticeDetail
        skill="reading"
        part="7"
        itemId="item-7"
      />,
    );

    const passage = await screen.findByRole("region", { name: "Passage" });
    const [rates, email] = within(passage).getAllByRole("article");
    expect(within(passage).getAllByRole("article")).toHaveLength(2);
    expect(
      within(rates).getByRole("heading", { name: "Airport Car Service" }),
    ).toBeInTheDocument();
    const table = within(rates).getByRole("table", { name: "FEES" });
    const rateRow = within(table).getByRole("row", {
      name: "Van (seats 8) $25 $40 $100",
    });
    expect(
      within(rateRow)
        .getAllByRole("cell")
        .map((cell) => cell.textContent),
    ).toEqual(["$25", "$40", "$100"]);
    expect(
      within(email)
        .getAllByRole("term")
        .map((term) => term.textContent),
    ).toEqual(["From", "Subject"]);
    expect(within(email).getByText("Booking")).toBeInTheDocument();
    expect(
      within(email).getByText("Please confirm the booking."),
    ).toBeInTheDocument();
  });
});
