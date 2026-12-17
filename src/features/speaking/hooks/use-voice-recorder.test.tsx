// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useVoiceRecorder } from "./use-voice-recorder";

const mic = vi.hoisted(() => ({
  status: "ready",
  stream: {
    current: { getAudioTracks: () => [{ readyState: "live" }] },
  },
  markLost: vi.fn(),
  acquire: vi.fn(),
}));
vi.mock("@/features/speaking/mic/mic-session-provider", () => ({
  useMicSession: () => mic,
}));

/** Like Firefox: records Ogg and clears `mimeType` before the stop event. */
class FirefoxRecorder {
  state = "inactive";
  mimeType = "";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = "recording";
    this.mimeType = "audio/ogg; codecs=opus";
  }
  stop() {
    const data = new Blob(["OggS"], { type: this.mimeType });
    this.state = "inactive";
    this.mimeType = "";
    this.ondataavailable?.({ data });
    this.onstop?.();
  }
}

beforeEach(() => {
  vi.stubGlobal("MediaRecorder", FirefoxRecorder);
  vi.stubGlobal("URL", {
    createObjectURL: () => "blob:take",
    revokeObjectURL: vi.fn(),
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("useVoiceRecorder", () => {
  it("keeps the recorded format when the browser clears mimeType on stop", () => {
    const { result } = renderHook(() => useVoiceRecorder());
    act(() => result.current.start(1));
    act(() => result.current.stop());

    expect(result.current.recordings[1].blob.type).toBe(
      "audio/ogg; codecs=opus",
    );
  });
});
