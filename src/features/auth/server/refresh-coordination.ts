import { createHash } from "node:crypto";

const ROTATION_GRACE_MS = 5_000;
const MAX_RECENT_ROTATIONS = 1_024;
const recentRotations = new Map<string, number>();
const inFlight = new Map<string, Promise<Response>>();

function tokenKey(refreshToken: string): string {
  return createHash("sha256").update(refreshToken).digest("hex");
}

function pruneRotations(now: number) {
  for (const [key, expiresAt] of recentRotations) {
    if (expiresAt <= now) recentRotations.delete(key);
  }
}

function recordRotation(key: string) {
  const now = Date.now();
  pruneRotations(now);
  recentRotations.delete(key);
  recentRotations.set(key, now + ROTATION_GRACE_MS);
  const oldest = recentRotations.keys().next().value;
  if (recentRotations.size > MAX_RECENT_ROTATIONS && oldest !== undefined) {
    recentRotations.delete(oldest);
  }
}

export async function coordinateRefresh(
  refreshToken: string,
  refresh: (wasRecentlyRotated: boolean) => Promise<Response>,
): Promise<Response> {
  const key = tokenKey(refreshToken);
  pruneRotations(Date.now());
  const pending = inFlight.get(key);
  if (pending) return (await pending).clone();

  const wasRecentlyRotated = recentRotations.has(key);
  // Share the HTTP response (with a sealed cookie), not the decrypted session.
  const result = Promise.resolve().then(() => refresh(wasRecentlyRotated));
  inFlight.set(key, result);
  try {
    const response = await result;
    if (response.status === 200) recordRotation(key);
    return response.clone();
  } finally {
    inFlight.delete(key);
  }
}

export function forgetRefreshRotation(refreshToken: string) {
  pruneRotations(Date.now());
  recentRotations.delete(tokenKey(refreshToken));
}
