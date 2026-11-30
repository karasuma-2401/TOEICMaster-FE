import type { ReactNode } from "react";
import { AudioLines, Coins, Gauge, TextCursorInput } from "lucide-react";
import { adminSecondary } from "@/features/admin/components/content/admin-styles";
import {
  formatAudioMinutes,
  formatAudioSeconds,
  formatFailureRetryRate,
  formatTokens,
  formatUsd,
  type AdminAiCostSummaryDto,
} from "../types";

export const aiCostPanel =
  "min-w-0 rounded-2xl border border-(--admin-border) bg-(--admin-surface) shadow-[0_1px_3px_rgb(62_44_30/8%)]";

const kpiGrid = "grid grid-cols-2 gap-3 xl:grid-cols-4";
const placeholder =
  "rounded-lg bg-(--admin-skeleton) motion-safe:animate-pulse";

export function AiCostDashboardSkeleton() {
  return (
    <div className="space-y-5">
      <output className="sr-only">Loading AI cost dashboard</output>
      <div
        aria-hidden="true"
        className={`${placeholder} h-14 w-64 max-w-full`}
      />
      <AiCostOverviewSkeleton />
      <AiCostLogsSkeleton />
    </div>
  );
}

export function AiCostOverviewSkeleton() {
  return (
    <output
      aria-busy="true"
      aria-label="Loading cost overview"
      className="block space-y-5"
    >
      <span aria-hidden="true" className={kpiGrid}>
        {["cost", "tokens", "audio", "rate"].map((card) => (
          <span className={`${aiCostPanel} block space-y-3 p-4`} key={card}>
            <span className={`${placeholder} block h-4 w-3/4`} />
            <span className={`${placeholder} block h-8 w-2/3`} />
            <span className={`${placeholder} block h-4 w-full`} />
          </span>
        ))}
      </span>
      <span
        aria-hidden="true"
        className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      >
        <span className={`${placeholder} block h-80`} />
        <span className={`${placeholder} block h-80`} />
      </span>
    </output>
  );
}

export function AiCostLogsSkeleton() {
  return (
    <output
      aria-busy="true"
      aria-label="Loading AI call logs"
      className="block space-y-3 p-4"
    >
      {["first", "second", "third"].map((row) => (
        <span
          aria-hidden="true"
          className={`${placeholder} block h-10`}
          key={row}
        />
      ))}
    </output>
  );
}

export function AiCostError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--admin-border) bg-(--admin-danger-soft) p-4 text-sm font-medium text-(--admin-danger)"
    >
      <p>{message}</p>
      <button className={adminSecondary} onClick={onRetry} type="button">
        Retry
      </button>
    </div>
  );
}

export function AiCostEmpty({ children }: { children: ReactNode }) {
  return (
    <p className="grid min-h-28 place-items-center rounded-xl border border-dashed border-(--admin-border) bg-(--admin-surface-muted) p-4 text-center text-sm text-(--admin-muted)">
      {children}
    </p>
  );
}

export function AiCostKpis({ summary }: { summary: AdminAiCostSummaryDto }) {
  const cards = [
    {
      id: "total-usd",
      title: "Total USD cost",
      icon: Coins,
      value: formatUsd(summary.totalEstimatedCostUsd),
      details: [
        ["Gemini", formatUsd(summary.geminiCostUsd)],
        ["Azure Speech", formatUsd(summary.azureSpeechCostUsd)],
      ],
    },
    {
      id: "gemini-tokens",
      title: "Gemini tokens",
      icon: TextCursorInput,
      value: formatTokens(summary.geminiTotalTokens, true),
      exact: formatTokens(summary.geminiTotalTokens),
      details: [
        ["Input", formatTokens(summary.geminiInputTokens)],
        ["Output", formatTokens(summary.geminiOutputTokens)],
      ],
    },
    {
      id: "azure-minutes",
      title: "Azure audio minutes",
      icon: AudioLines,
      value: formatAudioMinutes(summary.azureAudioMinutes),
      details: [
        ["Billed audio", formatAudioSeconds(summary.azureAudioSeconds)],
      ],
    },
    {
      id: "failure-rate",
      title: "Failure / retry rate",
      icon: Gauge,
      value: formatFailureRetryRate(summary.failureRetryRate),
      details: [
        [
          "Failed / retried",
          `${formatTokens(summary.failedCalls)} / ${formatTokens(summary.retriedCalls)}`,
        ],
        ["Total calls", formatTokens(summary.totalCalls)],
      ],
    },
  ];

  return (
    <section aria-label="AI usage totals" className={kpiGrid}>
      {cards.map(({ id, title, icon: Icon, value, exact, details }) => (
        <article
          className={`${aiCostPanel} p-3 sm:p-4`}
          data-testid={`ai-cost-kpi-${id}`}
          key={id}
        >
          <div className="flex items-center justify-between gap-1.5">
            <h2 className="text-xs font-semibold text-(--admin-muted) sm:text-sm">
              {title}
            </h2>
            <Icon
              aria-hidden="true"
              className="size-4 shrink-0 text-(--admin-brand-red)"
            />
          </div>
          <p className="mt-2 text-[clamp(1.05rem,4.6vw,1.65rem)] leading-tight font-bold tracking-tight break-words text-(--admin-ink) tabular-nums">
            {exact && exact !== value ? (
              <>
                <span aria-hidden="true" title={exact}>
                  {value}
                </span>
                <span className="sr-only">{exact}</span>
              </>
            ) : (
              value
            )}
          </p>
          <dl className="mt-2.5 space-y-1 text-xs tabular-nums">
            {details.map(([label, detail]) => (
              <div
                className="flex flex-wrap justify-between gap-x-2 gap-y-0.5"
                key={label}
              >
                <dt className="text-(--admin-muted)">{label}</dt>
                <dd className="font-medium text-(--admin-ink-soft)">
                  {detail}
                </dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
    </section>
  );
}
