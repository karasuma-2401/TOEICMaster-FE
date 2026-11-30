export const adminNavigation = [
  {
    label: "Users",
    href: "/admin/users",
    description: "Manage TOEICMaster accounts",
    enabled: true,
  },
  {
    label: "Data Bank",
    href: "/admin/exams",
    description: "Manage TOEIC exercise bank and exams",
    enabled: true,
    matches: ["/admin/content", "/admin/exams", "/admin/tests"],
  },
  {
    label: "Knowledge",
    href: "/admin/knowledge",
    description: "Manage knowledge articles, categories, and image library",
    enabled: true,
    matches: ["/admin/knowledge"],
  },
  {
    label: "AI Costs",
    href: "/admin/ai-costs",
    description: "Monitor Gemini and Azure Speech usage and estimated costs",
    enabled: true,
    matches: ["/admin/ai-costs"],
  },
] as const;

export function getAdminNavigationItem(pathname: string) {
  const isUnder = (path: string) =>
    pathname === path || pathname.startsWith(`${path}/`);
  return [...adminNavigation]
    .filter(
      (item) =>
        isUnder(item.href) ||
        ("matches" in item && item.matches.some((path) => isUnder(path))),
    )
    .sort((a, b) => b.href.length - a.href.length)[0];
}
