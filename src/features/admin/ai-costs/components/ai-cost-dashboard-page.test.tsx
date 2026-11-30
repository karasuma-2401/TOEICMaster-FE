// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError } from "@/shared/api/http";
import {
  emptySummary,
  emptyTrend,
  logPage,
  summary,
  trend,
} from "../../../../../tests/fixtures/ai-costs";
import {
  getAdminAiCostDailyTrend,
  getAdminAiCostSummary,
  getAdminAiUsageLogs,
} from "../api";
import { AiCostDashboardPage } from "./ai-cost-dashboard-page";

const { router, toastError } = vi.hoisted(() => ({
  router: { replace: vi.fn() },
  toastError: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock("@/shared/ui/toast", () => ({ toast: { error: toastError } }));
vi.mock("../api", () => ({
  getAdminAiCostSummary: vi.fn(),
  getAdminAiCostDailyTrend: vi.fn(),
  getAdminAiUsageLogs: vi.fn(),
}));
vi.mock("recharts", async (importOriginal) => {
  const { ResponsiveContainer, ...charts } =
    await importOriginal<typeof import("recharts")>();
  return {
    ...charts,
    ResponsiveContainer: ({
      children,
    }: React.ComponentProps<typeof ResponsiveContainer>) => (
      <ResponsiveContainer width={480} height={260}>
        {children}
      </ResponsiveContainer>
    ),
  };
});

const readSummary = vi.mocked(getAdminAiCostSummary);
const readTrend = vi.mocked(getAdminAiCostDailyTrend);
const readLogs = vi.mocked(getAdminAiUsageLogs);

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/admin/ai-costs?pageSize=1");
  readSummary.mockResolvedValue(summary);
  readTrend.mockResolvedValue(trend);
  readLogs.mockImplementation(async (search) => {
    const query = new URLSearchParams(search);
    return logPage({
      page: Number(query.get("page")),
      rows: query.has("model") ? [] : undefined,
    });
  });
});

afterEach(cleanup);

describe("AI cost dashboard", () => {
  it("renders loading states, KPIs, both charts, and formatted call data", async () => {
    render(<AiCostDashboardPage />);
    expect(
      screen.getByRole("status", { name: "Loading cost overview" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading AI call logs" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByTestId("ai-cost-kpi-total-usd"),
    ).toHaveTextContent("$12.46");
    expect(screen.getByTestId("ai-cost-kpi-gemini-tokens")).toHaveTextContent(
      "33.5K",
    );
    expect(screen.getByTestId("ai-cost-kpi-azure-minutes")).toHaveTextContent(
      "16.7 min",
    );
    expect(screen.getByTestId("ai-cost-kpi-failure-rate")).toHaveTextContent(
      "25%",
    );
    expect(
      screen
        .getByRole("region", { name: "Daily Cost Trend" })
        .querySelector("svg.recharts-surface"),
    ).toBeInTheDocument();
    expect(
      screen
        .getByRole("region", { name: "Feature Breakdown" })
        .querySelector("svg.recharts-surface"),
    ).toBeInTheDocument();
    const table = within(
      await screen.findByRole("table", { name: "AI usage call logs" }),
    );
    expect(table.getByText("$0.0004")).toBeInTheDocument();
    expect(table.getByText("920 tokens")).toBeInTheDocument();
    expect(table.getByText("INVALID_RESPONSE")).toBeInTheDocument();
    expect(table.getByText("1,234 ms")).toBeInTheDocument();
  });

  it("sets URL state, reloads only relevant data, and resets the log page when filtering", async () => {
    const { rerender } = render(<AiCostDashboardPage />);
    const apply = (change: () => void) => {
      change();
      rerender(<AiCostDashboardPage />);
    };
    await screen.findByRole("table");
    apply(() => fireEvent.click(screen.getByRole("button", { name: "Next" })));
    expect(await screen.findByText("42.5 s")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(window.location.search).toContain("page=2");
    expect(readSummary).toHaveBeenCalledTimes(1);

    apply(() =>
      fireEvent.change(screen.getByRole("combobox", { name: "Status" }), {
        target: { value: "Failed" },
      }),
    );
    await screen.findByText("gemini-2.5-flash");
    expect(window.location.search).not.toContain("page=2");
    expect(readLogs).toHaveBeenLastCalledWith(
      expect.stringContaining("status=Failed"),
      expect.any(AbortSignal),
    );
    expect(readTrend).toHaveBeenCalledTimes(1);

    apply(() =>
      fireEvent.change(
        screen.getByRole("searchbox", { name: "Filter by model" }),
        { target: { value: "missing + model" } },
      ),
    );
    expect(
      await screen.findByText("No AI call logs match the selected filters."),
    ).toBeInTheDocument();
    expect(readLogs).toHaveBeenLastCalledWith(
      expect.stringContaining("model=missing+%2B+model"),
      expect.any(AbortSignal),
    );
    apply(() =>
      fireEvent.click(screen.getByRole("button", { name: "Clear filters" })),
    );
    await screen.findByRole("table");
    expect(window.location.search).toBe("?pageSize=1");

    apply(() =>
      fireEvent.click(screen.getByRole("button", { name: "Last 7 days" })),
    );
    await screen.findByRole("region", { name: "Daily Cost Trend" });
    expect(window.location.search).toContain("range=7d");
    expect(screen.getByRole("button", { name: "Last 7 days" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(readSummary).toHaveBeenCalledTimes(2);
    apply(() =>
      fireEvent.change(screen.getByRole("combobox", { name: "Provider" }), {
        target: { value: "AzureSpeech" },
      }),
    );
    apply(() =>
      fireEvent.change(screen.getByRole("combobox", { name: "Feature" }), {
        target: { value: "Pronunciation" },
      }),
    );
    await screen.findByRole("table");
    expect(readSummary).toHaveBeenLastCalledWith(
      expect.stringContaining("provider=AzureSpeech&feature=Pronunciation"),
      expect.any(AbortSignal),
    );
    expect(readLogs).toHaveBeenLastCalledWith(
      expect.stringContaining("provider=AzureSpeech&feature=Pronunciation"),
      expect.any(AbortSignal),
    );
  });

  it("distinguishes an empty reporting window from an empty log filter", async () => {
    readSummary.mockResolvedValue(emptySummary);
    readTrend.mockResolvedValue(emptyTrend);
    readLogs.mockResolvedValue(logPage({ rows: [] }));
    render(<AiCostDashboardPage />);
    expect(
      await screen.findByText("No AI usage in the selected period."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("No AI call logs in the selected period."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("retries a section in error without clearing the other results", async () => {
    readSummary.mockRejectedValueOnce(new HttpError(503, "unavailable"));
    render(<AiCostDashboardPage />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to load the AI cost overview.");
    expect(await screen.findByRole("table")).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByTestId("ai-cost-kpi-total-usd"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(readLogs).toHaveBeenCalledTimes(1);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Refresh" })),
    );
    expect(readLogs).toHaveBeenCalledTimes(2);
  });

  it("toasts once and redirects when admin access is forbidden", async () => {
    readSummary.mockRejectedValue(new HttpError(403, "forbidden"));
    readLogs.mockRejectedValue(new HttpError(403, "forbidden"));
    render(<AiCostDashboardPage />);
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledExactlyOnceWith("/"),
    );
    expect(toastError).toHaveBeenCalledExactlyOnceWith(
      "Your account does not have permission to access the admin area.",
    );
    expect(screen.queryByTestId("ai-cost-dashboard")).not.toBeInTheDocument();
  });
});
