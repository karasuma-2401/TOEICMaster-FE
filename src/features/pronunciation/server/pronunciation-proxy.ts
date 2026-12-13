import { createBffProxy } from "@/shared/server/bff-proxy";
import { getUploadTimeoutMs } from "@/shared/server/upstream-timeout";

/** 1 MiB of audio plus room for the multipart envelope and text fields. */
export const maxAssessmentBytes = 1024 * 1024 + 64 * 1024;

/**
 * Forwards one recording to the backend pronunciation assessor. Without a
 * session the request still goes through so the backend decides (401 today).
 */
export const forwardPronunciationAssessment = createBffProxy({
  upstreamPath: "/api/v1/pronunciation/assessments",
  method: "POST",
  auth: "optional",
  sameOrigin: true,
  bodyMode: "multipart",
  maxBodyBytes: maxAssessmentBytes,
  timeoutMs: getUploadTimeoutMs,
  missingBaseUrlMessage: "Unable to score pronunciation right now.",
  unreachableMessage: "Unable to score pronunciation right now.",
  timeoutMessage: "The scoring service took too long to respond.",
  oversizeMessage: "Recording exceeds the size limit.",
});
