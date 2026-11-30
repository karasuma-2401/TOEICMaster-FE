"use client";

import { RefreshCw } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AdminFilterBar,
  AdminFilterSelect,
} from "@/features/admin/components/content/admin-filters";
import { AdminPageHeader } from "@/features/admin/components/content/admin-page-header";
import {
  adminFocus,
  adminSecondary,
} from "@/features/admin/components/content/admin-styles";
import { HttpError } from "@/shared/api/http";
import { toast } from "@/shared/ui/toast";
import {
  getAdminAiCostDailyTrend,
  getAdminAiCostSummary,
  getAdminAiUsageLogs,
} from "../api";
import {
  aiCostRanges,
  aiFeatureLabels,
  aiProviderLabels,
  getAiCostApiQueries,
  parseAiCostQuery,
  serializeAiCostQuery,
  type AiCostQuery,
  type AiCostRange,
  type AiUsageFeature,
  type AiProvider,
} from "../types";
import { AiCostCharts } from "./ai-cost-charts";
import {
  AiCostError,
  AiCostKpis,
  AiCostLogsSkeleton,
  AiCostOverviewSkeleton,
  aiCostPanel,
} from "./ai-cost-panels";
import { AiCostUsageLogs } from "./ai-cost-usage-log-table";

const ranges: AiCostRange[] = ["7d", "30d", "90d"];
const providers = (Object.keys(aiProviderLabels) as AiProvider[]).map(
  (value) => ({ value, label: aiProviderLabels[value] }),
);
const features = (Object.keys(aiFeatureLabels) as AiUsageFeature[]).map(
  (value) => ({ value, label: aiFeatureLabels[value] }),
);

type LoadResult<T> = { search: string; revision: number } & (
  { data: T } | { error: unknown }
);

function useAiCostResource<T>(
  search: string,
  revision: number,
  load: (search: string, signal: AbortSignal) => Promise<T>,
) {
  const [result, setResult] = useState<LoadResult<T>>();

  useEffect(() => {
    const controller = new AbortController();
    load(search, controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ search, revision, data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ search, revision, error });
      },
    );
    return () => controller.abort();
  }, [load, revision, search]);

  return result?.search === search && result.revision === revision
    ? result
    : undefined;
}

async function loadOverview(search: string, signal: AbortSignal) {
  const [summary, trend] = await Promise.all([
    getAdminAiCostSummary(search, signal),
    getAdminAiCostDailyTrend(search, signal),
  ]);
  return { summary, trend };
}

function isForbidden(result: { error: unknown } | object | undefined) {
  return (
    result &&
    "error" in result &&
    result.error instanceof HttpError &&
    result.error.status === 403
  );
}

export function AiCostDashboardPage() {
  const router = useRouter();
  const query = parseAiCostQuery(useSearchParams());
  const [now, setNow] = useState(() => new Date());
  const [overviewRevision, setOverviewRevision] = useState(0);
  const [logsRevision, setLogsRevision] = useState(0);
  const searches = getAiCostApiQueries(query, now);
  const overview = useAiCostResource(
    searches.overview,
    overviewRevision,
    loadOverview,
  );
  const logs = useAiCostResource(
    searches.logs,
    logsRevision,
    getAdminAiUsageLogs,
  );
  const forbidden = Boolean(isForbidden(overview) || isForbidden(logs));

  useEffect(() => {
    if (!forbidden) return;
    toast.error(
      "Your account does not have permission to access the admin area.",
    );
    router.replace("/");
  }, [forbidden, router]);

  function updateQuery(change: Partial<AiCostQuery>) {
    const url = new URL(window.location.href);
    const current = parseAiCostQuery(url.searchParams);
    const next = { ...current, ...change };
    const serialized = serializeAiCostQuery(next).toString();
    if (serialized === serializeAiCostQuery(current).toString()) return;
    url.search = serialized;
    if ("model" in change) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }

  function refresh() {
    setNow(new Date());
    setOverviewRevision((revision) => revision + 1);
    setLogsRevision((revision) => revision + 1);
  }

  if (forbidden) return null;

  return (
    <section
      aria-label="AI Cost Monitoring"
      data-testid="ai-cost-dashboard"
      className="min-w-0"
    >
      <AdminPageHeader
        title="AI Cost Monitoring"
        description="Track Gemini and Azure Speech usage, estimated USD costs, and call outcomes."
        actions={
          <button className={adminSecondary} onClick={refresh} type="button">
            <RefreshCw aria-hidden="true" className="size-4" />
            Refresh
          </button>
        }
      />
      <div className="space-y-5">
        <AdminFilterBar className={`${aiCostPanel} gap-3 p-3`}>
          <fieldset className="inline-flex max-w-full rounded-lg border border-(--admin-border) bg-(--admin-surface-muted) p-0.5">
            <legend className="sr-only">Date range</legend>
            {ranges.map((range) => (
              <button
                aria-pressed={query.range === range}
                className={`min-h-11 min-w-11 rounded-md px-2.5 text-xs font-semibold whitespace-nowrap transition sm:min-h-8 sm:px-3 ${adminFocus} ${query.range === range ? "bg-(--admin-surface) text-(--admin-brand-red) shadow-sm" : "text-(--admin-muted) hover:text-(--admin-ink)"}`}
                data-testid={`ai-cost-range-${range}`}
                key={range}
                onClick={() => updateQuery({ range, page: 1 })}
                type="button"
              >
                Last {aiCostRanges[range]} days
              </button>
            ))}
          </fieldset>
          <AdminFilterSelect
            ariaLabel="Provider"
            allLabel="All providers"
            allValue=""
            onChange={(provider) => updateQuery({ provider, page: 1 })}
            options={providers}
            value={query.provider}
            variant="native"
          />
          <AdminFilterSelect
            ariaLabel="Feature"
            allLabel="All features"
            allValue=""
            onChange={(feature) => updateQuery({ feature, page: 1 })}
            options={features}
            value={query.feature}
            variant="native"
          />
        </AdminFilterBar>

        {!overview ? (
          <AiCostOverviewSkeleton />
        ) : "data" in overview ? (
          <>
            <AiCostKpis summary={overview.data.summary} />
            <AiCostCharts
              summary={overview.data.summary}
              trend={overview.data.trend}
            />
          </>
        ) : (
          <AiCostError
            message="Unable to load the AI cost overview."
            onRetry={() => setOverviewRevision((revision) => revision + 1)}
          />
        )}

        <AiCostUsageLogs
          query={query}
          updateQuery={updateQuery}
          data={logs && "data" in logs ? logs.data : undefined}
        >
          {!logs ? (
            <AiCostLogsSkeleton />
          ) : "error" in logs ? (
            <div className="p-4">
              <AiCostError
                message="Unable to load AI call logs."
                onRetry={() => setLogsRevision((revision) => revision + 1)}
              />
            </div>
          ) : null}
        </AiCostUsageLogs>
      </div>
    </section>
  );
}
