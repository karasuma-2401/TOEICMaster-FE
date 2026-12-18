import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { knowledgeRequest } from "@/features/knowledge/public-api";
import Page from "./page";

const pushMock = vi.fn();
let currentSearch = "q=reading&pageNumber=2";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(currentSearch),
  useRouter: () => ({ push: pushMock }),
}));
vi.mock("@/features/knowledge/public-api", () => ({
  knowledgeRequest: vi.fn(),
}));

beforeEach(() => {
  vi.clearAllMocks();
  currentSearch = "q=reading&pageNumber=2";
});

it("restores filters and pagination from the URL without losing the query", async () => {
  vi.mocked(knowledgeRequest).mockImplementation(async (path) =>
    path === "categories"
      ? []
      : {
          items: [],
          pageNumber: 2,
          pageSize: 12,
          totalCount: 36,
          totalPages: 3,
          hasNextPage: true,
          hasPreviousPage: true,
        },
  );
  render(<Page />);
  expect(
    await screen.findByRole("link", { name: /next page/i }),
  ).toHaveAttribute("href", "/knowledge?q=reading&pageNumber=3");
  expect(screen.getByRole("textbox", { name: "Search articles" })).toHaveValue(
    "reading",
  );
  expect(knowledgeRequest).toHaveBeenCalledWith(
    "articles?q=reading&pageNumber=2",
    "GET",
    expect.any(AbortSignal),
  );
});

it("filters immediately when selecting a category and resets pagination", async () => {
  const user = userEvent.setup();
  const categoryId = "11111111-2222-3333-4444-555555555555";
  vi.mocked(knowledgeRequest).mockImplementation(async (path) =>
    path === "categories"
      ? [{ id: categoryId, name: "Grammar", slug: "grammar" }]
      : {
          items: [],
          pageNumber: 2,
          pageSize: 12,
          totalCount: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
  );
  render(<Page />);
  await screen.findByRole("option", { name: "Grammar" });
  await user.selectOptions(
    screen.getByRole("combobox", { name: "Category" }),
    categoryId,
  );
  expect(pushMock).toHaveBeenCalledWith(
    `/knowledge?q=reading&pageNumber=1&categoryId=${categoryId}`,
  );
});

it("syncs the Category select value after categories load asynchronously", async () => {
  const categoryId = "11111111-2222-3333-4444-555555555555";
  currentSearch = `categoryId=${categoryId}&pageNumber=1`;
  vi.mocked(knowledgeRequest).mockImplementation(async (path) =>
    path === "categories"
      ? [{ id: categoryId, name: "Grammar", slug: "grammar" }]
      : {
          items: [],
          pageNumber: 1,
          pageSize: 12,
          totalCount: 0,
          totalPages: 0,
          hasNextPage: false,
          hasPreviousPage: false,
        },
  );
  render(<Page />);
  await waitFor(() =>
    expect(screen.getByRole("combobox", { name: "Category" })).toHaveValue(
      categoryId,
    ),
  );
});
