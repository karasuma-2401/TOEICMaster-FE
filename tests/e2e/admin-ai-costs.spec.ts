import { expect, test } from "@playwright/test";
import {
  emptySummary,
  emptyTrend,
  logPage,
  summary,
  trend,
  usageRows,
} from "../fixtures/ai-costs";
import { loginAsAdmin } from "./admin-writing-helpers";

const viewports = [
  { name: "desktop", width: 1440, height: 900, mobile: false },
  { name: "mobile", width: 390, height: 844, mobile: true },
];

for (const { name, width, height, mobile } of viewports) {
  test.describe(`AI cost monitoring on ${name}`, () => {
    test.describe.configure({ timeout: 60_000 });
    test.use({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
    });

    test.beforeEach(async ({ context }) => {
      await loginAsAdmin(context);
    });

    test("navigates, renders charts, and synchronizes filters and pagination", async ({
      page,
    }, testInfo) => {
      const requests: { endpoint: string; query: URLSearchParams }[] = [];

      await page.route("**/api/admin/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/api/admin/users") {
          await route.fulfill({
            json: {
              items: [],
              page: 1,
              pageSize: 10,
              totalItems: 0,
              totalPages: 0,
              stats: {
                totalUsers: 0,
                activeUsers: 0,
                pendingUsers: 0,
                lockedUsers: 0,
              },
            },
          });
          return;
        }

        const endpoint = url.pathname.replace("/api/admin/ai-costs/", "");
        const query = url.searchParams;
        requests.push({ endpoint, query });
        if (endpoint === "summary" || endpoint === "trends/daily") {
          await route.fulfill({
            json: endpoint === "summary" ? summary : trend,
          });
        } else if (endpoint === "logs") {
          const rows = usageRows.filter(
            (row) =>
              (!query.has("provider") ||
                query.get("provider") === row.provider) &&
              (!query.has("feature") || query.get("feature") === row.feature) &&
              (!query.has("status") || query.get("status") === row.status) &&
              row.model.includes(query.get("model") ?? ""),
          );
          await route.fulfill({
            json: logPage({
              page: Number(query.get("page")),
              pageSize: Number(query.get("pageSize")),
              rows,
            }),
          });
        } else {
          await route.fulfill({ status: 404 });
        }
      });

      await page.goto("/admin/users");
      await expect(page.getByText("No users yet")).toBeVisible({
        timeout: 25_000,
      });
      if (mobile)
        await page.getByRole("button", { name: "Open admin menu" }).click();
      const aiCostsLink = page
        .getByRole("navigation", { name: "Admin", exact: true })
        .getByRole("link", { name: "AI Costs" });
      await aiCostsLink.click();
      await expect(page).toHaveURL(/\/admin\/ai-costs$/, { timeout: 25_000 });
      await expect(aiCostsLink).toHaveAttribute("aria-current", "page");
      await expect(
        page.getByRole("heading", { name: "AI Cost Monitoring" }),
      ).toBeVisible();
      await expect(page.getByTestId("ai-cost-kpi-total-usd")).toContainText(
        "$12.46",
      );
      await expect(page.getByTestId("ai-cost-kpi-gemini-tokens")).toContainText(
        "33.5K",
      );
      await expect(page.getByTestId("ai-cost-kpi-azure-minutes")).toContainText(
        "16.7 min",
      );
      await expect(page.getByTestId("ai-cost-kpi-failure-rate")).toContainText(
        "25%",
      );
      for (const chart of ["Daily Cost Trend", "Feature Breakdown"]) {
        await expect(
          page
            .getByRole("region", { name: chart })
            .locator("svg.recharts-surface"),
        ).toBeVisible();
      }
      const table = page.getByRole("table", { name: "AI usage call logs" });
      await expect(table.getByText("$0.0004")).toBeVisible();
      expect(
        await page.evaluate(() => {
          const { scrollWidth, clientWidth } = document.documentElement;
          return scrollWidth - clientWidth;
        }),
      ).toBeLessThanOrEqual(0);
      const logScroller = page.getByRole("region", {
        name: "Scrollable AI usage call logs",
      });
      expect(
        await logScroller.evaluate(
          (region) => region.scrollWidth > region.clientWidth,
        ),
      ).toBe(mobile);
      await page.screenshot({
        path: testInfo.outputPath(
          mobile ? "02-mobile-populated.png" : "01-desktop-populated.png",
        ),
        fullPage: true,
      });

      await page.getByTestId("ai-cost-range-7d").click();
      await expect(page).toHaveURL(/range=7d/);
      await expect(page.getByTestId("ai-cost-range-7d")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(table).toBeVisible();
      await expect
        .poll(() =>
          Array.from(
            new Set(
              requests
                .filter(
                  ({ query }) =>
                    Date.parse(query.get("toUtc") ?? "") -
                      Date.parse(query.get("fromUtc") ?? "") ===
                    7 * 86_400_000,
                )
                .map(({ endpoint }) => endpoint),
            ),
          ).sort(),
        )
        .toEqual(["logs", "summary", "trends/daily"]);

      await page
        .getByRole("combobox", { name: "Provider" })
        .selectOption("Gemini");
      await page
        .getByRole("combobox", { name: "Feature" })
        .selectOption("WritingEvaluation");
      await expect(page).toHaveURL(/provider=Gemini&feature=WritingEvaluation/);
      await expect(table.getByText("gemini-2.5-flash")).toBeVisible();
      await expect(table.getByText("42.5 s")).toHaveCount(0);
      await page.getByRole("combobox", { name: "Provider" }).selectOption("");
      await page.getByRole("combobox", { name: "Feature" }).selectOption("");

      await page.goto("/admin/ai-costs?range=7d&pageSize=1");
      await expect(table.getByText("gemini-2.5-flash")).toBeVisible();
      await expect(page.getByTestId("ai-cost-logs-prev")).toBeDisabled();
      await page.getByTestId("ai-cost-logs-next").click();
      await expect(page).toHaveURL(/page=2/);
      await expect(table.getByText("42.5 s")).toBeVisible();
      await expect(page.getByTestId("ai-cost-logs-next")).toBeDisabled();
      await page.getByTestId("ai-cost-logs-prev").click();
      await expect(table.getByText("gemini-2.5-flash")).toBeVisible();

      await page
        .getByRole("combobox", { name: "Status" })
        .selectOption("Failed");
      await page
        .getByRole("searchbox", { name: "Filter by model" })
        .fill("gemini");
      await expect(page).toHaveURL(/status=Failed&model=gemini/);
      await expect(table.getByText("INVALID_RESPONSE")).toBeVisible();
      if (!mobile) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: testInfo.outputPath("03-desktop-filtered.png"),
          fullPage: true,
        });
      }
      await page
        .getByRole("searchbox", { name: "Filter by model" })
        .fill("missing model");
      await expect(
        page.getByText("No AI call logs match the selected filters."),
      ).toBeVisible();
      await expect(page.getByTestId("ai-cost-kpi-total-usd")).toBeVisible();
      await page.getByRole("button", { name: "Clear filters" }).click();
      await expect(table.getByText("gemini-2.5-flash")).toBeVisible();
      await expect(page).toHaveURL(/\?range=7d&pageSize=1$/);
    });

    test("keeps low-cost ticks distinct, identifiers on one line, and mobile controls touch-sized", async ({
      page,
    }, testInfo) => {
      const lowCostDaily = {
        ...trend,
        points: trend.points.map((point, index) => ({
          ...point,
          azureSpeechCostUsd: index === 0 ? 0.034 : 0,
          geminiCostUsd: index === 1 ? 0.0049 : 0,
          totalEstimatedCostUsd: index === 0 ? 0.034 : index === 1 ? 0.0049 : 0,
        })),
      };
      const lowCostSummary = {
        ...summary,
        featureBreakdown: summary.featureBreakdown.map((row) => ({
          ...row,
          estimatedCostUsd: row.provider === "Gemini" ? 0.001 : 0.0049,
        })),
      };
      const email = "learner@example.test";
      const azureRow = {
        ...usageRows[1],
        userEmail: email,
        userId: usageRows[0].userId,
      };
      const rows = [
        azureRow,
        usageRows[0],
        {
          ...usageRows[0],
          id: "00000000-0000-4000-8000-000000000003",
          failureCode: "AUTHENTICATION",
        },
        ...Array.from({ length: 17 }, (_, index) => ({
          ...usageRows[0],
          id: `00000000-0000-4000-8000-${String(index + 10).padStart(12, "0")}`,
          failureCode: null,
          userEmail: null,
          userId: null,
        })),
      ];

      await page.route("**/api/admin/ai-costs/**", async (route) => {
        const { pathname } = new URL(route.request().url());
        await route.fulfill({
          json: pathname.endsWith("/summary")
            ? lowCostSummary
            : pathname.endsWith("/trends/daily")
              ? lowCostDaily
              : logPage({ pageSize: 20, rows }),
        });
      });
      await page.goto("/admin/ai-costs");

      const trendTicks = page
        .getByRole("region", { name: "Daily Cost Trend" })
        .locator("svg text")
        .filter({ hasText: /^\$/ });
      const featureTicks = page
        .getByRole("region", { name: "Feature Breakdown" })
        .locator("svg text")
        .filter({ hasText: /^\$/ });
      await expect(trendTicks).toHaveText(
        ["$0.00", "$0.01", "$0.02", "$0.03", "$0.04"],
        { timeout: 25_000 },
      );
      await expect(featureTicks).toHaveText([
        "$0.000",
        "$0.002",
        "$0.004",
        "$0.006",
      ]);

      const azure = page.getByRole("row").filter({ hasText: azureRow.model });
      const model = azure.getByText(azureRow.model, { exact: true });
      const user = azure.getByText(email, { exact: true });
      await expect(model).toHaveAttribute("title", azureRow.model);
      await expect(user).toHaveAttribute("title", email);
      const table = page.getByRole("table", { name: "AI usage call logs" });
      for (const text of [
        model,
        user,
        table.getByText("AUTHENTICATION", { exact: true }),
        table.getByText("INVALID_RESPONSE", { exact: true }),
      ]) {
        await expect(text).toBeVisible();
        const lineCount = await text.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return new Set(Array.from(range.getClientRects(), (rect) => rect.top))
            .size;
        });
        expect(lineCount, await text.innerText()).toBe(1);
      }

      if (mobile) {
        for (const control of [
          page.getByTestId("ai-cost-range-7d"),
          page.getByTestId("ai-cost-range-30d"),
          page.getByTestId("ai-cost-range-90d"),
          page.getByRole("combobox", { name: "Provider" }),
          page.getByRole("combobox", { name: "Feature" }),
          page.getByRole("combobox", { name: "Status" }),
          page.getByRole("searchbox", { name: "Filter by model" }),
        ]) {
          const box = await control.boundingBox();
          expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
        }
      }
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      ).toBeLessThanOrEqual(0);
      await page.screenshot({
        path: testInfo.outputPath(`fix-round-1-low-cost-${name}.png`),
        fullPage: true,
      });
    });

    test("shows distinct empty states and recovers from an overview error", async ({
      page,
    }, testInfo) => {
      let failSummary = true;
      await page.route("**/api/admin/ai-costs/**", async (route) => {
        const pathname = new URL(route.request().url()).pathname;
        if (pathname.endsWith("/summary")) {
          await route.fulfill(
            failSummary
              ? { status: 503, json: { title: "Service unavailable" } }
              : { json: emptySummary },
          );
        } else {
          await route.fulfill({
            json: pathname.endsWith("/trends/daily")
              ? emptyTrend
              : logPage({ rows: [] }),
          });
        }
      });

      await page.goto("/admin/ai-costs");
      const error = page
        .getByRole("alert")
        .filter({ hasText: "Unable to load the AI cost overview." });
      await expect(error).toBeVisible({ timeout: 25_000 });
      await expect(
        page.getByText("No AI call logs in the selected period."),
      ).toBeVisible();
      if (!mobile)
        await page.screenshot({
          path: testInfo.outputPath("04-desktop-empty-or-error.png"),
          fullPage: true,
        });
      failSummary = false;
      await error.getByRole("button", { name: "Retry" }).click();
      await expect(error).toHaveCount(0);
      await expect(
        page.getByText("No AI usage in the selected period."),
      ).toBeVisible();
      await expect(
        page.getByText("No feature usage in the selected period."),
      ).toBeVisible();
    });
  });
}
