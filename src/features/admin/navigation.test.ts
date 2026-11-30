import { describe, expect, it } from "vitest";
import { adminNavigation, getAdminNavigationItem } from "./navigation";

describe("getAdminNavigationItem", () => {
  it("contains only current admin destinations and matches AI Costs", () => {
    expect(adminNavigation.map(({ label }) => label)).toEqual([
      "Users",
      "Data Bank",
      "Knowledge",
      "AI Costs",
    ]);
    expect(adminNavigation.every(({ enabled }) => enabled)).toBe(true);
    expect(getAdminNavigationItem("/admin/ai-costs")?.label).toBe("AI Costs");
    expect(getAdminNavigationItem("/admin/ai-costs-archive")).toBeUndefined();
  });
  it("keeps the data section active for every skill's content, test, and exam pages", () => {
    for (const path of [
      "/admin/exams",
      "/admin/exams/reading/exam-id/revision-id",
      "/admin/content/writing",
      "/admin/content/speaking",
      "/admin/tests/writing",
      "/admin/tests/speaking",
    ])
      expect(getAdminNavigationItem(path)?.label).toBe("Data Bank");
    expect(getAdminNavigationItem("/admin/users")?.label).toBe("Users");
    expect(getAdminNavigationItem("/admin/knowledge")?.label).toBe("Knowledge");
    expect(getAdminNavigationItem("/admin/knowledge/new")?.label).toBe(
      "Knowledge",
    );
  });
});
