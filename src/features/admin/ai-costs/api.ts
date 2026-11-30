import { requestJson } from "@/shared/api/http";
import {
  parseAiCostDailyTrend,
  parseAiCostSummary,
  parseAiUsageLogPage,
} from "./types";

const base = "/api/admin/ai-costs";

export function getAdminAiCostSummary(search: string, signal?: AbortSignal) {
  return requestJson(`${base}/summary?${search}`, {
    method: "GET",
    signal,
    parse: parseAiCostSummary,
    fallbackMessage: "Unable to load the AI cost summary.",
  });
}

export function getAdminAiCostDailyTrend(search: string, signal?: AbortSignal) {
  return requestJson(`${base}/trends/daily?${search}`, {
    method: "GET",
    signal,
    parse: parseAiCostDailyTrend,
    fallbackMessage: "Unable to load the daily cost trend.",
  });
}

export function getAdminAiUsageLogs(search: string, signal?: AbortSignal) {
  return requestJson(`${base}/logs?${search}`, {
    method: "GET",
    signal,
    parse: parseAiUsageLogPage,
    fallbackMessage: "Unable to load AI call logs.",
  });
}
