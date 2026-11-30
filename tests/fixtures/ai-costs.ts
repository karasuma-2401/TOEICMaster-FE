import type {
  AdminAiCostDailyTrendDto,
  AdminAiCostSummaryDto,
  AdminAiUsageLogPageDto,
} from "@/features/admin/ai-costs/types";

const window = {
  fromUtc: "2026-11-01T00:00:00+00:00",
  toUtc: "2026-11-08T00:00:00+00:00",
};

export const emptySummary: AdminAiCostSummaryDto = {
  ...window,
  totalEstimatedCostUsd: 0,
  geminiCostUsd: 0,
  azureSpeechCostUsd: 0,
  geminiInputTokens: 0,
  geminiOutputTokens: 0,
  geminiTotalTokens: 0,
  azureAudioSeconds: 0,
  azureAudioMinutes: 0,
  totalCalls: 0,
  succeededCalls: 0,
  retriedCalls: 0,
  failedCalls: 0,
  failureRetryRate: 0,
  averageLatencyMs: 0,
  featureBreakdown: [],
};

export const summary: AdminAiCostSummaryDto = {
  ...emptySummary,
  totalEstimatedCostUsd: 12.457,
  geminiCostUsd: 8.357,
  azureSpeechCostUsd: 4.1,
  geminiInputTokens: 23_456,
  geminiOutputTokens: 10_000,
  geminiTotalTokens: 33_456,
  azureAudioSeconds: 1002,
  azureAudioMinutes: 16.7,
  totalCalls: 8,
  succeededCalls: 6,
  retriedCalls: 1,
  failedCalls: 1,
  failureRetryRate: 0.25,
  averageLatencyMs: 962.5,
  featureBreakdown: [
    {
      feature: "WritingEvaluation",
      provider: "Gemini",
      totalCalls: 5,
      succeededCalls: 4,
      retriedCalls: 0,
      failedCalls: 1,
      inputTokens: 23_456,
      outputTokens: 10_000,
      totalTokens: 33_456,
      audioSeconds: 0,
      estimatedCostUsd: 8.357,
    },
    {
      feature: "Pronunciation",
      provider: "AzureSpeech",
      totalCalls: 3,
      succeededCalls: 2,
      retriedCalls: 1,
      failedCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      audioSeconds: 1002,
      estimatedCostUsd: 4.1,
    },
  ],
};

export const emptyTrend: AdminAiCostDailyTrendDto = { ...window, points: [] };

export const trend: AdminAiCostDailyTrendDto = {
  ...emptyTrend,
  points: [
    {
      date: "2026-11-05",
      totalEstimatedCostUsd: 3.407,
      geminiCostUsd: 2.357,
      azureSpeechCostUsd: 1.05,
      geminiTotalTokens: 10_000,
      azureAudioMinutes: 2,
      totalCalls: 2,
      failedOrRetriedCalls: 0,
    },
    {
      date: "2026-11-06",
      totalEstimatedCostUsd: 1,
      geminiCostUsd: 1,
      azureSpeechCostUsd: 0,
      geminiTotalTokens: 2000,
      azureAudioMinutes: 0,
      totalCalls: 2,
      failedOrRetriedCalls: 1,
    },
    {
      date: "2026-11-07",
      totalEstimatedCostUsd: 8.05,
      geminiCostUsd: 5,
      azureSpeechCostUsd: 3.05,
      geminiTotalTokens: 21_456,
      azureAudioMinutes: 14.7,
      totalCalls: 4,
      failedOrRetriedCalls: 1,
    },
  ],
};

export const usageRows: AdminAiUsageLogPageDto["items"] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    model: "gemini-2.5-flash",
    provider: "Gemini",
    feature: "WritingEvaluation",
    status: "Failed",
    failureCode: "INVALID_RESPONSE",
    inputTokens: 600,
    outputTokens: 320,
    totalTokens: 920,
    audioDurationSeconds: null,
    estimatedCostUsd: 0.0004,
    latencyMs: 1234,
    createdAtUtc: "2026-11-07T15:12:21Z",
    userId: "00000000-0000-4000-8000-000000000010",
    userEmail: "learner@example.com",
    attemptId: "00000000-0000-4000-8000-000000000020",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    model: "azure-speech-pronunciation-assessment",
    provider: "AzureSpeech",
    feature: "Pronunciation",
    status: "Succeeded",
    failureCode: null,
    inputTokens: null,
    outputTokens: null,
    totalTokens: null,
    audioDurationSeconds: 42.5,
    estimatedCostUsd: 0.015,
    latencyMs: 720,
    createdAtUtc: "2026-11-06T09:10:11Z",
    userId: null,
    userEmail: null,
    attemptId: null,
  },
];

export function logPage({
  page = 1,
  pageSize = 1,
  rows = usageRows,
}: {
  page?: number;
  pageSize?: number;
  rows?: typeof usageRows;
} = {}): AdminAiUsageLogPageDto {
  return {
    items: rows.slice((page - 1) * pageSize, page * pageSize),
    page,
    pageSize,
    totalItems: rows.length,
    totalPages: Math.ceil(rows.length / pageSize),
  };
}
