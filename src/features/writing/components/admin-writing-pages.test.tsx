// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AdminWritingContentPage } from "./admin-writing-pages";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  archive: vi.fn(),
  upload: vi.fn(),
}));
vi.mock("@/features/writing/admin-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/writing/admin-api")>()),
  listWritingExercises: mocks.list,
  archiveWritingExercise: mocks.archive,
  uploadWritingImage: mocks.upload,
}));
vi.mock("@/features/admin/components/content/content-tabs", () => ({
  ContentTabs: () => null,
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("shows the actual image and keywords when previewing a Part 1 exercise", async () => {
  mocks.list.mockResolvedValue({
    items: [
      {
        id: "exercise-1",
        part: 1,
        code: "WP1-01",
        topic: "Office",
        difficulty: "EASY",
        status: "PUBLISHED",
        imageAssetId: "asset-1",
        imageAlt: "A person at a desk",
        keywordOne: "person",
        keywordTwo: "desk",
        version: 1,
        updatedAtUtc: "2026-01-01T00:00:00Z",
      },
    ],
    totalCount: 1,
  });
  render(<AdminWritingContentPage />);
  fireEvent.click(
    await screen.findByRole("button", { name: "View" }, { timeout: 10000 }),
  );
  const dialog = screen.getByRole("dialog", { name: "Preview exercise" });
  expect(
    within(dialog).getByRole("img", { name: "A person at a desk" }),
  ).toHaveAttribute("src", "/api/admin/writing/media/asset-1");
  expect(within(dialog).getByText("person")).toBeInTheDocument();
  expect(within(dialog).getByText("desk")).toBeInTheDocument();
  expect(within(dialog).queryByText("asset-1")).not.toBeInTheDocument();
});

it("locks a dedicated workspace to its route Part", async () => {
  mocks.list.mockResolvedValue({ items: [], totalCount: 0 });

  render(<AdminWritingContentPage part={2} />);

  await screen.findByText("No matching exercises found");
  expect(mocks.list).toHaveBeenLastCalledWith(
    expect.objectContaining({ part: 2 }),
    expect.any(AbortSignal),
  );
  expect(
    screen.queryByRole("button", { name: /Part 1/i }),
  ).not.toBeInTheDocument();
});

it("confirms exercise archiving with an accessible ConfirmDialog instead of window.confirm", async () => {
  mocks.list.mockResolvedValue({
    items: [
      {
        id: "exercise-1",
        part: 1,
        code: "WP1-01",
        topic: "Office",
        difficulty: "EASY",
        status: "PUBLISHED",
        imageAssetId: "asset-1",
        imageAlt: "A person at a desk",
        keywordOne: "person",
        keywordTwo: "desk",
        version: 3,
        updatedAtUtc: "2026-01-01T00:00:00Z",
      },
    ],
    totalCount: 1,
  });
  mocks.archive.mockResolvedValue(undefined);
  render(<AdminWritingContentPage />);

  fireEvent.click(
    await screen.findByRole("button", { name: "Archive" }, { timeout: 10000 }),
  );
  expect(
    screen.getByRole("dialog", { name: "Archive WP1-01?" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByTestId("confirm-dialog-cancel"));
  expect(mocks.archive).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  fireEvent.click(screen.getByTestId("confirm-dialog-confirm"));
  await screen.findByText("Exercise archived.");
  expect(mocks.archive).toHaveBeenCalledWith("exercise-1", 3);
});

it.each([1, 2, 3] as const)(
  "offers the Part %i Excel template in the import dialog",
  async (part) => {
    mocks.list.mockResolvedValue({ items: [], totalCount: 0 });
    render(<AdminWritingContentPage part={part} />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Import Excel/ }),
    );
    const link = screen.getByRole("link", { name: "Download Excel template" });
    expect(link).toHaveAttribute(
      "href",
      `/templates/writing-part-${part}-import-template.xlsx`,
    );
    expect(link).toHaveAttribute("download");
  },
);

it("requires meaningful Part 1 image alt text before uploading an image", async () => {
  mocks.list.mockResolvedValue({ items: [], totalCount: 0 });
  render(<AdminWritingContentPage part={1} />);
  fireEvent.click(await screen.findByRole("button", { name: /Add exercise/ }));
  const alt = screen.getByRole("textbox", { name: "Image alt text *" });
  expect(alt).toBeRequired();
  fireEvent.change(alt, { target: { value: "   " } });
  fireEvent.change(screen.getByLabelText(/Prompt image/), {
    target: {
      files: [new File(["image"], "prompt.png", { type: "image/png" })],
    },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Keyword 1 *" }), {
    target: { value: "office" },
  });
  fireEvent.change(screen.getByRole("textbox", { name: "Keyword 2 *" }), {
    target: { value: "desk" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save exercise" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Enter image alt text.",
  );
  expect(mocks.upload).not.toHaveBeenCalled();
});
