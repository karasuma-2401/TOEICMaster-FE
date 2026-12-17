import { describe, expect, it } from "vitest";
import { authUrl, isProtectedPath, safeReturnTo } from "./protected-routes";

it("protects exam and exercise entry pages while allowing guests to browse libraries", () => {
  for (const href of [
    "/exams/lr/test-1",
    "/speaking/tests/test-2/practice?mode=full",
    "/speaking/exercises/item-1/practice",
    "/writing/tests/test-3?mode=full",
    "/writing/practice/2/item-3",
    "/reading/practice/5/item-2",
    "/listening/practice/1/item-1",
    "/history",
  ]) {
    expect(isProtectedPath(href.split("?")[0])).toBe(true);
    expect(safeReturnTo(href)).toBe(href);
  }
  expect(isProtectedPath("/reading/practice/5")).toBe(false);
  expect(isProtectedPath("/speaking")).toBe(false);
  expect(isProtectedPath("/flashcards")).toBe(false);
  expect(safeReturnTo("/flashcards?deck=travel")).toBe(
    "/flashcards?deck=travel",
  );
});

const paths = ["/dashboard", "/practice"] as const;

describe("protected routes", () => {
  it("matches a protected path and its descendants on segment boundaries", () => {
    expect(isProtectedPath("/dashboard", paths)).toBe(true);
    expect(isProtectedPath("/dashboard/results", paths)).toBe(true);
    expect(isProtectedPath("/practices", paths)).toBe(false);
    expect(isProtectedPath("/", paths)).toBe(false);
    expect(isProtectedPath("/profile")).toBe(true);
    expect(isProtectedPath("/profile/security")).toBe(true);
    expect(isProtectedPath("/admin/users")).toBe(true);
    expect(isProtectedPath("/administrator")).toBe(false);
  });

  it("keeps only same-origin destinations within protected paths", () => {
    expect(safeReturnTo("/dashboard?tab=progress", paths)).toBe(
      "/dashboard?tab=progress",
    );
    expect(safeReturnTo("https://example.com/dashboard", paths)).toBe("/");
    expect(safeReturnTo("//example.com/dashboard", paths)).toBe("/");
    expect(safeReturnTo("/\\example.com/dashboard", paths)).toBe("/");
    expect(safeReturnTo("/public", paths)).toBe("/");
    expect(safeReturnTo(["/dashboard"], paths)).toBe("/");
  });

  it("preserves an accepted destination between auth pages", () => {
    expect(authUrl("/login", "/dashboard?tab=progress")).toBe(
      "/login?next=%2Fdashboard%3Ftab%3Dprogress",
    );
    expect(authUrl("/register", "/")).toBe("/register");
    expect(safeReturnTo("/profile")).toBe("/profile");
    expect(safeReturnTo("/admin/users")).toBe("/admin/users");
  });
});
