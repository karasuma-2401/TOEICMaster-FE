// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getSession } from "@/features/auth/api";
import { PracticeSidebar, PracticeSidebarNav } from "./practice-sidebar";

const navigation = vi.hoisted(() => ({ pathname: "/pronunciation" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

vi.mock("@/features/auth/api", () => ({ getSession: vi.fn() }));

beforeEach(() => {
  vi.mocked(getSession).mockResolvedValue({
    status: "authenticated",
    user: { id: "1", email: "qa@example.com", displayName: "QA" },
  });

  navigation.pathname = "/pronunciation";
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("PracticeSidebar", () => {
  it("renders icons alongside labels when expanded", async () => {
    render(<PracticeSidebarNav />);

    await screen.findByRole("link", { name: "History" });
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(10);
    links.forEach((link) => {
      expect(link.querySelector("svg[aria-hidden='true']")).toBeInTheDocument();
    });
    expect(screen.getByText("Exams")).toBeVisible();
    expect(screen.getByText("Exercises")).toBeVisible();
    expect(screen.getByRole("link", { name: "Knowledge" })).toHaveAttribute(
      "href",
      "/knowledge",
    );
    expect(screen.getByText("Flashcards")).toBeVisible();
    expect(screen.getByText("Pronunciation")).toBeVisible();
    expect(screen.getByText("History")).toBeVisible();
  });

  it("renders icon-only links with accessible names and tooltips when collapsed", async () => {
    render(<PracticeSidebarNav collapsed />);

    await screen.findByRole("link", { name: "History" });
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(10);
    links.forEach((link) => {
      expect(link.querySelector("svg[aria-hidden='true']")).toBeInTheDocument();
      expect(link.textContent?.trim()).toBe("");
    });
    expect(screen.queryByText("Listening & Reading")).not.toBeInTheDocument();
    expect(screen.queryByText("Flashcards")).not.toBeInTheDocument();
    expect(screen.queryByText("Pronunciation")).not.toBeInTheDocument();
    expect(screen.queryByText("History")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pronunciation" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Pronunciation" })).toHaveAttribute(
      "title",
      "Pronunciation",
    );
    expect(screen.getByRole("link", { name: "History" })).not.toHaveAttribute(
      "aria-current",
    );
    const listeningReadingLinks = screen.getAllByRole("link", {
      name: "Listening & Reading",
    });
    expect(listeningReadingLinks).toHaveLength(2);
    expect(listeningReadingLinks[0]).toHaveAttribute(
      "title",
      "Exams · Listening & Reading",
    );
    expect(listeningReadingLinks[1]).toHaveAttribute(
      "title",
      "Exercises · Listening & Reading",
    );
  });

  it("toggles width state in both directions and persists the preference", async () => {
    const user = userEvent.setup();
    render(<PracticeSidebar />);

    const sidebar = screen.getByTestId("practice-sidebar");
    const toggle = screen.getByTestId("practice-sidebar-toggle");
    expect(sidebar).toHaveAttribute("data-collapsed", "false");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-label", "Collapse sidebar");

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-label", "Expand sidebar");
    expect(window.localStorage.getItem("toeicmaster.sidebar.collapsed")).toBe(
      "1",
    );

    await user.click(toggle);
    expect(sidebar).toHaveAttribute("data-collapsed", "false");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(toggle).toHaveAttribute("aria-label", "Collapse sidebar");
    expect(
      window.localStorage.getItem("toeicmaster.sidebar.collapsed"),
    ).not.toBe("1");
  });

  it("loads the saved collapsed preference", () => {
    window.localStorage.setItem("toeicmaster.sidebar.collapsed", "1");
    render(<PracticeSidebar />);

    expect(screen.getByTestId("practice-sidebar")).toHaveAttribute(
      "data-collapsed",
      "true",
    );
  });

  it("falls back to expanded when localStorage is unavailable", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    render(<PracticeSidebar />);

    expect(screen.getByTestId("practice-sidebar")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
  });

  it("keeps the control usable when localStorage writes fail", async () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    const user = userEvent.setup();
    render(<PracticeSidebar />);

    await user.click(screen.getByRole("button", { name: "Collapse sidebar" }));

    expect(screen.getByTestId("practice-sidebar")).toHaveAttribute(
      "data-collapsed",
      "false",
    );
  });

  it("highlights the active route in the navigation", () => {
    navigation.pathname = "/speaking/parts/2";
    render(<PracticeSidebarNav />);

    const link = screen
      .getAllByRole("link", { name: "Speaking" })
      .find(
        (candidate) => candidate.getAttribute("href") === "/speaking/parts/1",
      );
    expect(link).toBeDefined();
    expect(link).toHaveAttribute("aria-current", "page");

    const examSpeakingLink = screen
      .getAllByRole("link", { name: "Speaking" })
      .find((candidate) => candidate.getAttribute("href") === "/speaking");
    expect(examSpeakingLink).toBeDefined();
    expect(examSpeakingLink).not.toHaveAttribute("aria-current");
  });

  it("marks exam L&R active on /exams/lr/* and leaves all items inactive on / and /profile", () => {
    navigation.pathname = "/exams/lr/123";
    const { rerender } = render(<PracticeSidebarNav />);

    const examLr = screen
      .getAllByRole("link", { name: "Listening & Reading" })
      .find(
        (candidate) => candidate.getAttribute("href") === "/listening-reading",
      );
    expect(examLr).toHaveAttribute("aria-current", "page");

    navigation.pathname = "/";
    rerender(<PracticeSidebarNav />);
    for (const link of screen.getAllByRole("link")) {
      expect(link).not.toHaveAttribute("aria-current", "page");
    }

    navigation.pathname = "/profile";
    rerender(<PracticeSidebarNav />);
    for (const link of screen.getAllByRole("link")) {
      expect(link).not.toHaveAttribute("aria-current", "page");
    }
  });
});
