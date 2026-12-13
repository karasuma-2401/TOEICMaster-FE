export const DEFAULT_UPSTREAM_TIMEOUT_MS = 45_000;
export const DEFAULT_UPLOAD_TIMEOUT_MS = 60_000;
export const DEFAULT_HEALTH_TIMEOUT_MS = 15_000;

function resolveTimeoutMs(
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!value || /\D/.test(value)) return fallback;

  const timeout = Number(value);
  if (!Number.isInteger(timeout) || timeout <= 0) return fallback;

  return Math.min(max, Math.max(min, timeout));
}

export function getUpstreamTimeoutMs(): number {
  return resolveTimeoutMs(
    process.env.API_UPSTREAM_TIMEOUT_MS,
    DEFAULT_UPSTREAM_TIMEOUT_MS,
    1_000,
    120_000,
  );
}

export function getUploadTimeoutMs(): number {
  return resolveTimeoutMs(
    process.env.API_UPLOAD_TIMEOUT_MS,
    DEFAULT_UPLOAD_TIMEOUT_MS,
    5_000,
    180_000,
  );
}

export function getHealthTimeoutMs(): number {
  return resolveTimeoutMs(
    process.env.API_HEALTH_TIMEOUT_MS,
    DEFAULT_HEALTH_TIMEOUT_MS,
    1_000,
    60_000,
  );
}
