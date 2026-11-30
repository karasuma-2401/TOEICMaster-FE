import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  aiFeatureLabels,
  aiProviderLabels,
  formatTokens,
  formatUsd,
  getUsdAxisScale,
  type AdminAiCostDailyTrendDto,
  type AdminAiCostSummaryDto,
  type AiUsageFeature,
} from "../types";
import { AiCostEmpty, aiCostPanel } from "./ai-cost-panels";

const providerColors = {
  Gemini: "var(--admin-brand-red)",
  AzureSpeech: "var(--sp-lr, #2f55d4)",
};
const features = {
  WritingEvaluation: { short: "Writing", color: "var(--sp-write, #2f7d4f)" },
  SpeakingSpeech: { short: "Speech", color: providerColors.AzureSpeech },
  SpeakingLanguage: { short: "Language", color: "var(--sp-speak, #7c3aed)" },
  Pronunciation: { short: "Pronun.", color: "var(--admin-brand-orange)" },
} satisfies Record<AiUsageFeature, { short: string; color: string }>;

const tick = { fill: "var(--admin-muted)", fontSize: 11 };
const tooltipStyle = {
  borderRadius: 10,
  borderColor: "var(--admin-border)",
  fontSize: 12,
};
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("en-US", {
  dateStyle: "long",
  timeZone: "UTC",
});
const formatCostTooltip = (value: unknown) =>
  typeof value === "number" ? formatUsd(value) : "";

export function AiCostCharts({
  summary,
  trend,
}: {
  summary: AdminAiCostSummaryDto;
  trend: AdminAiCostDailyTrendDto;
}) {
  const breakdown = Object.entries(aiFeatureLabels).map(([feature, label]) => {
    const rows = summary.featureBreakdown.filter(
      (row) => row.feature === feature,
    );
    const { short, color } = features[feature as AiUsageFeature];
    return {
      feature,
      label,
      short,
      color,
      calls: rows.reduce((total, row) => total + row.totalCalls, 0),
      cost: rows.reduce((total, row) => total + row.estimatedCostUsd, 0),
    };
  });
  const dailyAxis = getUsdAxisScale(
    trend.points.reduce(
      (maximum, point) =>
        Math.max(maximum, point.geminiCostUsd, point.azureSpeechCostUsd),
      0,
    ),
    4,
  );
  const featureAxis = getUsdAxisScale(
    breakdown.reduce((maximum, row) => Math.max(maximum, row.cost), 0),
    3,
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section
        aria-label="Daily Cost Trend"
        data-testid="ai-cost-daily-trend-chart"
        className={`${aiCostPanel} p-4 sm:p-5`}
      >
        <h2 className="text-base font-semibold text-(--admin-ink)">
          Daily Cost Trend
        </h2>
        <p className="mt-1 text-xs text-(--admin-muted)">
          Estimated cost by provider, grouped by UTC date.
        </p>
        <div className="mt-4">
          {trend.points.some((point) => point.totalCalls > 0) ? (
            <>
              <div className="h-[270px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <LineChart
                    accessibilityLayer
                    data={trend.points}
                    margin={{ top: 10, right: 12, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="var(--admin-border)"
                      vertical={false}
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="date"
                      tickFormatter={(date: string) =>
                        shortDate.format(new Date(date))
                      }
                      minTickGap={28}
                      tick={tick}
                      tickMargin={8}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      {...dailyAxis}
                      width={81}
                      interval={0}
                      tick={tick}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={formatCostTooltip}
                      labelFormatter={(date) =>
                        typeof date === "string"
                          ? fullDate.format(new Date(date))
                          : ""
                      }
                    />
                    <Line
                      type="linear"
                      dataKey="geminiCostUsd"
                      name={aiProviderLabels.Gemini}
                      stroke={providerColors.Gemini}
                      strokeWidth={2.5}
                      dot={trend.points.length === 1}
                      isAnimationActive={false}
                    />
                    <Line
                      type="linear"
                      dataKey="azureSpeechCostUsd"
                      name={aiProviderLabels.AzureSpeech}
                      stroke={providerColors.AzureSpeech}
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                      dot={trend.points.length === 1}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <ul
                className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-(--admin-ink-soft)"
                aria-label="Providers"
              >
                <li className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-5 border-t-2 border-(--admin-brand-red)"
                  />
                  Gemini
                </li>
                <li className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="w-5 border-t-2 border-dashed"
                    style={{ borderColor: providerColors.AzureSpeech }}
                  />
                  Azure Speech
                </li>
              </ul>
            </>
          ) : (
            <AiCostEmpty>No AI usage in the selected period.</AiCostEmpty>
          )}
        </div>
      </section>

      <section
        aria-label="Feature Breakdown"
        data-testid="ai-cost-feature-breakdown-chart"
        className={`${aiCostPanel} p-4 sm:p-5`}
      >
        <h2 className="text-base font-semibold text-(--admin-ink)">
          Feature Breakdown
        </h2>
        <p className="mt-1 text-xs text-(--admin-muted)">
          Estimated cost and call volume by feature.
        </p>
        <div className="mt-4">
          {summary.totalCalls > 0 ? (
            <>
              <div className="h-[162px] min-w-0">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <BarChart
                    accessibilityLayer
                    data={breakdown}
                    margin={{ top: 10, right: 8 }}
                  >
                    <CartesianGrid
                      stroke="var(--admin-border)"
                      vertical={false}
                      strokeDasharray="3 4"
                    />
                    <XAxis
                      dataKey="short"
                      interval={0}
                      tick={tick}
                      tickMargin={6}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      {...featureAxis}
                      width={76}
                      interval={0}
                      tick={tick}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={formatCostTooltip}
                      labelFormatter={(short) =>
                        breakdown.find((row) => row.short === short)?.label ??
                        short
                      }
                      cursor={{ fill: "var(--admin-surface-muted)" }}
                    />
                    <Bar
                      dataKey="cost"
                      name="Estimated cost"
                      maxBarSize={30}
                      radius={[4, 4, 0, 0]}
                      isAnimationActive={false}
                    >
                      {breakdown.map((row) => (
                        <Cell fill={row.color} key={row.feature} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul
                className="mt-2 divide-y divide-(--admin-border) text-xs"
                aria-label="Feature costs and calls"
              >
                {breakdown.map((row) => (
                  <li
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 py-1.5 tabular-nums sm:grid-cols-[minmax(0,1fr)_auto_auto]"
                    key={row.feature}
                  >
                    <span className="flex items-center gap-2 text-(--admin-ink)">
                      <span
                        aria-hidden="true"
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: row.color }}
                      />
                      {row.label}
                    </span>
                    <span className="col-start-1 pl-4 text-(--admin-muted) sm:col-start-auto sm:pl-0">
                      {formatTokens(row.calls)}{" "}
                      {row.calls === 1 ? "call" : "calls"}
                    </span>
                    <span className="col-start-2 row-start-1 row-span-2 text-right font-semibold text-(--admin-ink) sm:col-start-auto sm:row-auto">
                      {formatUsd(row.cost)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <AiCostEmpty>No feature usage in the selected period.</AiCostEmpty>
          )}
        </div>
      </section>
    </div>
  );
}
