import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getHealthTimeoutMs,
  getUploadTimeoutMs,
  getUpstreamTimeoutMs,
} from "./upstream-timeout";

afterEach(() => vi.unstubAllEnvs());

describe.each([
  {
    env: "API_UPSTREAM_TIMEOUT_MS",
    getTimeout: getUpstreamTimeoutMs,
    fallback: 45_000,
    min: 1_000,
    max: 120_000,
  },
  {
    env: "API_UPLOAD_TIMEOUT_MS",
    getTimeout: getUploadTimeoutMs,
    fallback: 60_000,
    min: 5_000,
    max: 180_000,
  },
  {
    env: "API_HEALTH_TIMEOUT_MS",
    getTimeout: getHealthTimeoutMs,
    fallback: 15_000,
    min: 1_000,
    max: 60_000,
  },
])("$env", ({ env, getTimeout, fallback, min, max }) => {
  it("defaults when unset and reads subsequent overrides at call time", () => {
    vi.stubEnv(env, undefined);
    expect(getTimeout()).toBe(fallback);

    vi.stubEnv(env, "24567");
    expect(getTimeout()).toBe(24_567);

    vi.stubEnv(env, "30001");
    expect(getTimeout()).toBe(30_001);
  });

  it("clamps positive integers to the allowed bounds", () => {
    vi.stubEnv(env, String(min - 1));
    expect(getTimeout()).toBe(min);

    vi.stubEnv(env, String(max + 1));
    expect(getTimeout()).toBe(max);
  });

  it.each([
    "",
    " \t\n",
    " 45000 ",
    "45000\n",
    "abc",
    "45000ms",
    "NaN",
    "Infinity",
    "45000.5",
    "45000.0",
    "45e3",
    "0xafc8",
    "0",
    "-5000",
  ])("uses the default for invalid value %j", (value) => {
    vi.stubEnv(env, value);
    expect(getTimeout()).toBe(fallback);
  });

  it("uses the default for a non-finite integer string", () => {
    vi.stubEnv(env, "9".repeat(309));
    expect(getTimeout()).toBe(fallback);
  });
});
