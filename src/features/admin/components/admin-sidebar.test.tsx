// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminSidebar } from "./admin-sidebar";

const { usePathname } = vi.hoisted(() => ({ usePathname: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname }));
vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: React.ComponentProps<"a">) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

describe("AdminSidebar", () => {
  const props = {
    isCollapsed: false,
    isMobileOpen: false,
    onCloseMobile: vi.fn(),
    onToggleCollapsed: vi.fn(),
  };

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    usePathname.mockReturnValue("/admin/users");
  });

  it("marks the current admin section and offers the collapse control", () => {
    render(<AdminSidebar {...props} />);
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(props.onToggleCollapsed).toHaveBeenCalledOnce();
  });

  it("opens Listening and Reading management from the data-bank sidebar item", () => {
    render(<AdminSidebar {...props} />);

    expect(screen.getByRole("link", { name: "Data Bank" })).toHaveAttribute(
      "href",
      "/admin/exams",
    );
    expect(screen.queryByTitle("Coming soon")).not.toBeInTheDocument();
  });

  it("links to and highlights AI Costs when active", () => {
    usePathname.mockReturnValue("/admin/ai-costs");
    render(<AdminSidebar {...props} isCollapsed />);
    const link = screen.getByRole("link", { name: "AI Costs" });
    expect(link).toHaveAttribute("href", "/admin/ai-costs");
    expect(link).toHaveAttribute("aria-current", "page");
  });

  it("closes the mobile menu when its backdrop is selected", () => {
    render(<AdminSidebar {...props} isMobileOpen />);
    fireEvent.click(screen.getByRole("button", { name: "Close admin menu" }));
    expect(props.onCloseMobile).toHaveBeenCalledOnce();
  });
});
