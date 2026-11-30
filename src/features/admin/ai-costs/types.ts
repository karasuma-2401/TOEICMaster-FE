import type { components } from "@/shared/api/generated/openapi.types";
import {
  isGuid,
  isIsoDate,
  isNonNegativeInteger,
  isNullableGuid,
  isNullableString,
  isNumber,
  isOneOf,
  isPositiveInteger,
  isRecord,
  isString,
} from "@/shared/lib/guards";

type Schemas = components["schemas"];
export type AdminAiCostSummaryDto = Schemas["AdminAiCostSummaryDto"];
export type AdminAiCostDailyTrendDto = Schemas["AdminAiCostDailyTrendDto"];
export type AdminAiUsageLogPageDto = Schemas["AdminAiUsageLogPageDto"];
export type AiProvider = Schemas["AiProvider"];
export type AiUsageFeature = Schemas["AiUsageFeature"];
export type AiUsageStatus = Schemas["AiUsageStatus"];

export const aiProviderLabels = {
  Gemini: "Gemini",
  AzureSpeech: "Azure Speech",
} satisfies Record<AiProvider, string>;

export const aiFeatureLabels = {
  WritingEvaluation: "Writing evaluation",
  SpeakingSpeech: "Speaking speech",
  SpeakingLanguage: "Speaking language",
  Pronunciation: "Pronunciation",
} satisfies Record<AiUsageFeature, string>;

export const aiStatusLabels = {
  Succeeded: "Succeeded",
  Retried: "Retried",
  Failed: "Failed",
} satisfies Record<AiUsageStatus, string>;

export const aiCostRanges = { "7d": 7, "30d": 30, "90d": 90 } as const;
export type AiCostRange = keyof typeof aiCostRanges;

const isProvider = isOneOf(["Gemini", "AzureSpeech"] satisfies AiProvider[]);
const isFeature = isOneOf([
  "WritingEvaluation",
  "SpeakingSpeech",
  "SpeakingLanguage",
  "Pronunciation",
] satisfies AiUsageFeature[]);
const isStatus = isOneOf([
  "Succeeded",
  "Retried",
  "Failed",
] satisfies AiUsageStatus[]);
const isRange = isOneOf(["7d", "30d", "90d"] satisfies AiCostRange[]);

export const aiCostModelMaxLength = 128;

export interface AiCostQuery {
  range: AiCostRange;
  provider: AiProvider | "";
  feature: AiUsageFeature | "";
  status: AiUsageStatus | "";
  model: string;
  page: number;
  pageSize: number;
}

type Search = Pick<URLSearchParams, "get">;
const defaultPageSize = 20;
const maxPageSize = 100;
const maxPage = 2_147_483_647;

function readPositiveInteger(
  value: string | null,
  max: number,
  fallback: number,
) {
  if (!value || !/^\d+$/.test(value)) return fallback;
  const parsed = Number(value);
  return isPositiveInteger(parsed) && parsed <= max ? parsed : fallback;
}

export function parseAiCostQuery(params: Search): AiCostQuery {
  const range = params.get("range");
  const provider = params.get("provider");
  const feature = params.get("feature");
  const status = params.get("status");
  return {
    range: isRange(range) ? range : "30d",
    provider: isProvider(provider) ? provider : "",
    feature: isFeature(feature) ? feature : "",
    status: isStatus(status) ? status : "",
    model: (params.get("model") ?? "").slice(0, aiCostModelMaxLength),
    page: readPositiveInteger(params.get("page"), maxPage, 1),
    pageSize: readPositiveInteger(
      params.get("pageSize"),
      maxPageSize,
      defaultPageSize,
    ),
  };
}

export function serializeAiCostQuery(query: AiCostQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.range !== "30d") params.set("range", query.range);
  if (query.provider) params.set("provider", query.provider);
  if (query.feature) params.set("feature", query.feature);
  if (query.status) params.set("status", query.status);
  if (query.model) params.set("model", query.model);
  if (query.page !== 1) params.set("page", String(query.page));
  if (query.pageSize !== defaultPageSize)
    params.set("pageSize", String(query.pageSize));
  return params;
}

export function getAiCostUtcWindow(range: AiCostRange, now: Date) {
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - aiCostRanges[range]);
  return { fromUtc: from.toISOString(), toUtc: now.toISOString() };
}

export function getAiCostApiQueries(query: AiCostQuery, now: Date) {
  const overview = new URLSearchParams(getAiCostUtcWindow(query.range, now));
  if (query.provider) overview.set("provider", query.provider);
  if (query.feature) overview.set("feature", query.feature);

  const logs = new URLSearchParams(overview);
  if (query.status) logs.set("status", query.status);
  const model = query.model.trim();
  if (model) logs.set("model", model);
  logs.set("page", String(query.page));
  logs.set("pageSize", String(query.pageSize));
  return { overview: overview.toString(), logs: logs.toString() };
}

type Shape<T> = { [Key in keyof T]-?: (value: unknown) => value is T[Key] };

function recordOf<T>(shape: Shape<T>): (value: unknown) => value is T {
  return (value): value is T =>
    isRecord(value) &&
    (Object.keys(shape) as (keyof T & string)[]).every((key) =>
      shape[key](value[key]),
    );
}

function arrayOf<T>(guard: (value: unknown) => value is T) {
  return (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(guard);
}

function nullable<T>(guard: (value: unknown) => value is T) {
  return (value: unknown): value is T | null => value === null || guard(value);
}

const isNonNegativeNumber = (value: unknown): value is number =>
  isNumber(value) && value >= 0;
const isRate = (value: unknown): value is number =>
  isNonNegativeNumber(value) && value <= 1;
const isPageSize = (value: unknown): value is number =>
  isPositiveInteger(value) && value <= maxPageSize;
const isUtcTimestamp = (value: unknown): value is string =>
  isIsoDate(value) && /(?:Z|[+-]00:?00)$/.test(value);
const isCalendarDate = (value: unknown): value is string =>
  isIsoDate(value) &&
  value.length === 10 &&
  new Date(value).toISOString().startsWith(value);
const count = isNonNegativeInteger;
const callCounts = {
  totalCalls: count,
  succeededCalls: count,
  retriedCalls: count,
  failedCalls: count,
};
const providerCosts = {
  totalEstimatedCostUsd: isNonNegativeNumber,
  geminiCostUsd: isNonNegativeNumber,
  azureSpeechCostUsd: isNonNegativeNumber,
};

const isFeatureBreakdown = recordOf<Schemas["AdminAiFeatureBreakdownDto"]>({
  ...callCounts,
  feature: isFeature,
  provider: isProvider,
  inputTokens: count,
  outputTokens: count,
  totalTokens: count,
  audioSeconds: isNonNegativeNumber,
  estimatedCostUsd: isNonNegativeNumber,
});

const isSummary = recordOf<AdminAiCostSummaryDto>({
  ...callCounts,
  ...providerCosts,
  fromUtc: isUtcTimestamp,
  toUtc: isUtcTimestamp,
  geminiInputTokens: count,
  geminiOutputTokens: count,
  geminiTotalTokens: count,
  azureAudioSeconds: isNonNegativeNumber,
  azureAudioMinutes: isNonNegativeNumber,
  failureRetryRate: isRate,
  averageLatencyMs: isNonNegativeNumber,
  featureBreakdown: arrayOf(isFeatureBreakdown),
});

const isDailyPoint = recordOf<Schemas["AdminAiCostDailyPointDto"]>({
  ...providerCosts,
  date: isCalendarDate,
  geminiTotalTokens: count,
  azureAudioMinutes: isNonNegativeNumber,
  totalCalls: count,
  failedOrRetriedCalls: count,
});

const isDailyTrend = recordOf<AdminAiCostDailyTrendDto>({
  fromUtc: isUtcTimestamp,
  toUtc: isUtcTimestamp,
  points: arrayOf(isDailyPoint),
});

const isUsageLogItem = recordOf<Schemas["AdminAiUsageLogItemDto"]>({
  id: isGuid,
  model: isString,
  provider: isProvider,
  feature: isFeature,
  status: isStatus,
  inputTokens: nullable(count),
  outputTokens: nullable(count),
  totalTokens: nullable(count),
  audioDurationSeconds: nullable(isNonNegativeNumber),
  estimatedCostUsd: isNonNegativeNumber,
  latencyMs: count,
  failureCode: isNullableString,
  attemptId: isNullableGuid,
  userId: isNullableGuid,
  userEmail: isNullableString,
  createdAtUtc: isUtcTimestamp,
});

const isLogPage = recordOf<AdminAiUsageLogPageDto>({
  items: arrayOf(isUsageLogItem),
  page: isPositiveInteger,
  pageSize: isPageSize,
  totalItems: count,
  totalPages: count,
});

function parser<T>(guard: (value: unknown) => value is T, label: string) {
  return (value: unknown): T => {
    if (!guard(value)) throw new Error(`Invalid AI cost ${label} response.`);
    return value;
  };
}

export const parseAiCostSummary = parser(isSummary, "summary");
export const parseAiCostDailyTrend = parser(isDailyTrend, "daily trend");
export const parseAiUsageLogPage = parser(isLogPage, "log page");

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const preciseUsd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 3,
  maximumFractionDigits: 8,
  roundingPriority: "lessPrecision",
});
const grouped = new Intl.NumberFormat("en-US");
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const duration = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const rate = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 2,
});

export function formatUsd(value: number) {
  if (value > 0 && value < 0.00000001) return "<$0.00000001";
  return (value > 0 && value < 0.01 ? preciseUsd : usd).format(value);
}

export function getUsdAxisScale(maxValue: number, intervalCount: number) {
  const targetStep =
    maxValue === 0 ? 0.01 : Math.max(maxValue / intervalCount, 1e-9);
  const exponent = Math.floor(Math.log10(targetStep));
  const magnitude = 10 ** exponent;
  const multiplier =
    [1, 2, 5, 10].find((candidate) => candidate * magnitude >= targetStep) ??
    10;
  const step = multiplier * magnitude;
  const fractionDigits = Math.max(2, -exponent - (multiplier === 10 ? 1 : 0));
  const intervals = Math.min(
    intervalCount,
    Math.ceil(maxValue / step) || intervalCount,
  );
  const ticks = Array.from({ length: intervals + 1 }, (_, index) =>
    Number((index * step).toFixed(fractionDigits)),
  );
  const axisUsd = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
  const domain: [number, number] = [0, ticks[intervals]];
  return { domain, ticks, tickFormatter: axisUsd.format };
}

export const formatTokens = (value: number, abbreviated = false) =>
  (abbreviated ? compact : grouped).format(value);
export const formatAudioMinutes = (value: number) =>
  `${duration.format(value)} min`;
export const formatAudioSeconds = (value: number) =>
  `${duration.format(value)} s`;
export const formatFailureRetryRate = (value: number) => rate.format(value);
export const formatLatency = (value: number) => `${duration.format(value)} ms`;
