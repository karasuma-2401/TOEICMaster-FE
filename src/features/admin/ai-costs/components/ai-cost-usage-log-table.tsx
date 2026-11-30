import type { ReactNode } from "react";
import {
  AdminBadge,
  type AdminBadgeTone,
} from "@/features/admin/components/content/admin-badges";
import {
  AdminFilterBar,
  AdminFilterSelect,
  AdminSearchField,
} from "@/features/admin/components/content/admin-filters";
import { adminSecondary } from "@/features/admin/components/content/admin-styles";
import {
  aiCostModelMaxLength,
  aiFeatureLabels,
  aiProviderLabels,
  aiStatusLabels,
  formatAudioSeconds,
  formatLatency,
  formatTokens,
  formatUsd,
  type AdminAiUsageLogPageDto,
  type AiCostQuery,
  type AiUsageStatus,
} from "../types";
import { AiCostEmpty, aiCostPanel } from "./ai-cost-panels";

const statuses: { label: string; value: AiUsageStatus }[] = [
  { label: "Succeeded", value: "Succeeded" },
  { label: "Retried", value: "Retried" },
  { label: "Failed", value: "Failed" },
];
const tones: Record<AiUsageStatus, AdminBadgeTone> = {
  Succeeded: "success",
  Retried: "warning",
  Failed: "danger",
};
const timestamp = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});
const cell = "px-2 py-3 align-top";
const secondary = "mt-1 block text-xs text-(--admin-muted)";
const unavailable = "N/A";
type LogItem = AdminAiUsageLogPageDto["items"][number];

function LogUsage({ log }: { log: LogItem }) {
  if (log.provider === "AzureSpeech") {
    return log.audioDurationSeconds === null
      ? unavailable
      : formatAudioSeconds(log.audioDurationSeconds);
  }
  const { inputTokens, outputTokens, totalTokens } = log;
  if (inputTokens === null && outputTokens === null && totalTokens === null)
    return unavailable;
  return (
    <>
      <span>
        {totalTokens === null
          ? "Total unavailable"
          : `${formatTokens(totalTokens)} tokens`}
      </span>
      <span className={secondary}>
        {inputTokens === null ? unavailable : formatTokens(inputTokens)} in /{" "}
        {outputTokens === null ? unavailable : formatTokens(outputTokens)} out
      </span>
    </>
  );
}

export function AiCostUsageLogTable({
  data,
}: {
  data: AdminAiUsageLogPageDto;
}) {
  return (
    <section
      aria-label="Scrollable AI usage call logs"
      className="overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--admin-brand-red)"
    >
      <table
        aria-label="AI usage call logs"
        className="w-full min-w-[920px] text-left text-sm tabular-nums"
        data-testid="ai-cost-logs-table"
      >
        <thead className="bg-(--admin-surface-muted) text-xs font-semibold text-(--admin-muted)">
          <tr>
            {[
              "Timestamp (UTC)",
              "Feature / Provider",
              "Model",
              "Usage",
              "Estimated cost",
              "Latency",
              "Status / Failure",
              "User / Attempt",
            ].map((heading) => (
              <th
                className={`${cell} whitespace-nowrap`}
                key={heading}
                scope="col"
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-(--admin-border)">
          {data.items.map((log) => {
            const user = log.userEmail ?? log.userId;
            return (
              <tr className="hover:bg-(--admin-row-hover)" key={log.id}>
                <td className={cell}>
                  <time
                    className="whitespace-nowrap"
                    dateTime={log.createdAtUtc}
                  >
                    {timestamp.format(new Date(log.createdAtUtc))}
                  </time>
                </td>
                <td className={cell}>
                  {aiFeatureLabels[log.feature]}
                  <span className={secondary}>
                    {aiProviderLabels[log.provider]}
                  </span>
                </td>
                <td className={cell}>
                  <span className="block w-32 truncate" title={log.model}>
                    {log.model}
                  </span>
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  <LogUsage log={log} />
                </td>
                <td className={`${cell} font-semibold whitespace-nowrap`}>
                  {formatUsd(log.estimatedCostUsd)}
                </td>
                <td className={`${cell} whitespace-nowrap`}>
                  {formatLatency(log.latencyMs)}
                </td>
                <td className={`${cell} min-w-32`}>
                  <AdminBadge tone={tones[log.status]}>
                    {aiStatusLabels[log.status]}
                  </AdminBadge>
                  {log.failureCode && (
                    <div className="mt-1">
                      <AdminBadge tone="neutral">{log.failureCode}</AdminBadge>
                    </div>
                  )}
                </td>
                <td className={cell}>
                  <span
                    className="block w-36 truncate"
                    title={user ?? undefined}
                  >
                    {user ?? "No associated user"}
                  </span>
                  <span className={`${secondary} whitespace-nowrap`}>
                    {log.attemptId ? (
                      <>
                        Attempt{" "}
                        <abbr title={log.attemptId}>
                          {log.attemptId.slice(0, 8)}
                        </abbr>
                      </>
                    ) : (
                      "No attempt"
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export function AiCostUsageLogs({
  query,
  updateQuery,
  data,
  children,
}: {
  query: AiCostQuery;
  updateQuery: (change: Partial<AiCostQuery>) => void;
  data?: AdminAiUsageLogPageDto;
  children?: ReactNode;
}) {
  const hasFilters = Boolean(
    query.status || query.model.trim() || query.provider || query.feature,
  );

  return (
    <section aria-labelledby="ai-cost-log-title" className={aiCostPanel}>
      <div className="border-b border-(--admin-border) p-4 sm:p-5">
        <h2
          className="text-base font-semibold text-(--admin-ink)"
          id="ai-cost-log-title"
        >
          AI Call Logs
        </h2>
        <p className="mt-1 text-xs text-(--admin-muted)">
          Inspect provider calls, billed usage, and outcomes.
        </p>
        <AdminFilterBar className="mt-4">
          <AdminFilterSelect
            ariaLabel="Status"
            allLabel="All statuses"
            allValue=""
            options={statuses}
            testId="ai-cost-filter-status"
            value={query.status}
            variant="native"
            onChange={(status) => updateQuery({ status, page: 1 })}
          />
          <AdminSearchField
            label="Filter by model"
            placeholder="Filter by model"
            value={query.model}
            testId="ai-cost-filter-model"
            touchSize
            maxLength={aiCostModelMaxLength}
            onChange={(model) => updateQuery({ model, page: 1 })}
          />
          <button
            className={`${adminSecondary} h-9 px-3 text-xs`}
            disabled={!query.status && !query.model}
            onClick={() => updateQuery({ status: "", model: "", page: 1 })}
            type="button"
          >
            Clear filters
          </button>
        </AdminFilterBar>
      </div>
      {children}
      {data && (
        <>
          {data.items.length ? (
            <AiCostUsageLogTable data={data} />
          ) : (
            <div className="p-4 sm:p-5">
              <AiCostEmpty>
                {data.totalItems > 0
                  ? "No AI call logs on this page."
                  : hasFilters
                    ? "No AI call logs match the selected filters."
                    : "No AI call logs in the selected period."}
              </AiCostEmpty>
            </div>
          )}
          {data.totalPages > 0 && (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-(--admin-border) px-4 py-3 sm:px-5">
              <p className="text-xs font-medium text-(--admin-muted)">
                {`Page ${formatTokens(data.page)} of ${formatTokens(data.totalPages)} - ${formatTokens(data.totalItems)} ${data.totalItems === 1 ? "call" : "calls"}`}
              </p>
              <div className="flex gap-2">
                <button
                  className={`${adminSecondary} h-9 px-3 text-xs`}
                  data-testid="ai-cost-logs-prev"
                  disabled={data.page <= 1}
                  onClick={() =>
                    updateQuery({
                      page: Math.min(data.page - 1, data.totalPages),
                    })
                  }
                  type="button"
                >
                  Previous
                </button>
                <button
                  className={`${adminSecondary} h-9 px-3 text-xs`}
                  data-testid="ai-cost-logs-next"
                  disabled={data.page >= data.totalPages}
                  onClick={() => updateQuery({ page: data.page + 1 })}
                  type="button"
                >
                  Next
                </button>
              </div>
            </footer>
          )}
        </>
      )}
    </section>
  );
}
