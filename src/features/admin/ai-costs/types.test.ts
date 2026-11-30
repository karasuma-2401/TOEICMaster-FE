import { describe, expect, it } from "vitest";
import {
  logPage,
  summary,
  trend,
  usageRows,
} from "../../../../tests/fixtures/ai-costs";
import {
  formatAudioMinutes,
  formatAudioSeconds,
  formatFailureRetryRate,
  formatLatency,
  formatTokens,
  formatUsd,
  getAiCostApiQueries,
  getAiCostUtcWindow,
  getUsdAxisScale,
  parseAiCostDailyTrend,
  parseAiCostQuery,
  parseAiCostSummary,
  parseAiUsageLogPage,
  serializeAiCostQuery,
} from "./types";

describe("AI cost response boundaries", () => {
  it("parses each generated payload and keeps nullable fields", () => {
    const rows = logPage({ pageSize: 20 });
    expect(parseAiCostSummary(summary)).toEqual(summary);
    expect(parseAiCostDailyTrend(trend)).toEqual(trend);
    expect(parseAiUsageLogPage(rows)).toEqual(rows);
  });

  it("rejects invalid metrics, enum values, calendar dates and nullable IDs", () => {
    expect(() =>
      parseAiCostSummary({ ...summary, failureRetryRate: 1.02 }),
    ).toThrow("summary");
    expect(() =>
      parseAiCostSummary({
        ...summary,
        featureBreakdown: [
          { ...summary.featureBreakdown[0], provider: "Google" },
        ],
      }),
    ).toThrow("summary");
    expect(() =>
      parseAiCostDailyTrend({
        ...trend,
        points: [{ ...trend.points[0], date: "2026-02-30" }],
      }),
    ).toThrow("daily trend");
    expect(() =>
      parseAiUsageLogPage({
        ...logPage(),
        items: [{ ...usageRows[0], attemptId: "bad" }],
      }),
    ).toThrow("log page");
    expect(() =>
      parseAiUsageLogPage({
        ...logPage(),
        items: [{ ...usageRows[0], inputTokens: undefined }],
      }),
    ).toThrow("log page");
  });
});

describe("AI cost filters", () => {
  it("round-trips URL state and defaults invalid values safely", () => {
    const query = parseAiCostQuery(
      new URLSearchParams(
        "range=90d&provider=AzureSpeech&feature=Pronunciation&status=Failed&model=Azure+%2B+Speech&page=2&pageSize=30",
      ),
    );
    expect(query).toEqual({
      range: "90d",
      provider: "AzureSpeech",
      feature: "Pronunciation",
      status: "Failed",
      model: "Azure + Speech",
      page: 2,
      pageSize: 30,
    });
    expect(parseAiCostQuery(serializeAiCostQuery(query))).toEqual(query);
    const bad = new URLSearchParams(
      "range=all&provider=azure&feature=none&status=oops&page=1e4&pageSize=101",
    );
    expect(serializeAiCostQuery(parseAiCostQuery(bad)).toString()).toBe("");
    expect(
      parseAiCostQuery(
        new URLSearchParams({ model: "a".repeat(129), page: "2147483648" }),
      ),
    ).toMatchObject({ page: 1, model: "a".repeat(128) });
  });

  it("uses the same rolling UTC bounds for all calls and isolates log filters", () => {
    const now = new Date("2026-11-01T01:30:00-07:00");
    expect(getAiCostUtcWindow("7d", now)).toEqual({
      fromUtc: "2026-10-25T08:30:00.000Z",
      toUtc: "2026-11-01T08:30:00.000Z",
    });
    const query = parseAiCostQuery(
      new URLSearchParams({
        range: "7d",
        provider: "Gemini",
        status: "Failed",
        model: "  gemini + azure  ",
        page: "2",
      }),
    );
    const { overview, logs } = getAiCostApiQueries(query, now);
    const overviewParams = Object.fromEntries(new URLSearchParams(overview));
    expect(overviewParams).toEqual({
      ...getAiCostUtcWindow("7d", now),
      provider: "Gemini",
    });
    expect(Object.fromEntries(new URLSearchParams(logs))).toEqual({
      ...overviewParams,
      status: "Failed",
      model: "gemini + azure",
      page: "2",
      pageSize: "20",
    });
  });
});

it("formats estimates, usage and latency without losing micro-costs", () => {
  expect([0, 0.0004, 0.00000001, 12.457].map(formatUsd)).toEqual([
    "$0.00",
    "$0.0004",
    "$0.00000001",
    "$12.46",
  ]);
  expect(formatTokens(33_456)).toBe("33,456");
  expect(formatTokens(33_456, true)).toBe("33.5K");
  expect(formatAudioMinutes(16.7)).toBe("16.7 min");
  expect(formatAudioSeconds(1002)).toBe("1,002 s");
  expect(formatLatency(1234)).toBe("1,234 ms");
  expect(formatFailureRetryRate(0.125)).toBe("12.5%");
});

describe("getUsdAxisScale", () => {
  it.each([
    {
      max: 0.034,
      intervals: 4,
      labels: ["$0.00", "$0.01", "$0.02", "$0.03", "$0.04"],
    },
    {
      max: 0.0049,
      intervals: 3,
      labels: ["$0.000", "$0.002", "$0.004", "$0.006"],
    },
    {
      max: 0.00000001,
      intervals: 4,
      labels: ["$0.000000000", "$0.000000005", "$0.000000010"],
    },
    {
      max: 12.46,
      intervals: 3,
      labels: ["$0.00", "$5.00", "$10.00", "$15.00"],
    },
    { max: 0, intervals: 3, labels: ["$0.00", "$0.01", "$0.02", "$0.03"] },
  ])(
    "produces distinct labels at one precision for a maximum of $max",
    ({ max, intervals, labels }) => {
      const axis = getUsdAxisScale(max, intervals);

      expect(axis.ticks.map(axis.tickFormatter)).toEqual(labels);
      expect(axis.ticks[0]).toBe(0);
      expect(axis.domain).toEqual([0, axis.ticks.at(-1)]);
      expect(axis.domain[1]).toBeGreaterThanOrEqual(max);
    },
  );
});
