import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PracticeAudioPlayer } from "./practice-audio-player";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function setup() {
  const { container } = render(
    <PracticeAudioPlayer src="https://media.example.com/clip.mp3" />,
  );
  const audio = container.querySelector("audio")!;
  Object.defineProperty(audio, "duration", { configurable: true, value: 10 });
  fireEvent.loadedMetadata(audio);
  return audio;
}

function selectRange(audio: HTMLAudioElement) {
  audio.currentTime = 1.2;
  fireEvent.click(screen.getByRole("button", { name: "Set A" }));
  audio.currentTime = 4.5;
  fireEvent.click(screen.getByRole("button", { name: "Set B" }));
}

describe("PracticeAudioPlayer", () => {
  it("keeps native transport and waits for a valid A/B range before enabling looping", () => {
    const audio = setup();
    expect(audio.controls).toBe(true);
    expect(screen.getByRole("button", { name: "Set B" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeDisabled();
    selectRange(audio);
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeEnabled();
  });

  it("repeats the selected range, clamps seeking, and allows playback outside it when cleared", () => {
    const audio = setup();
    selectRange(audio);
    fireEvent.click(screen.getByRole("button", { name: "Loop A–B" }));
    expect(audio.currentTime).toBe(1.2);
    expect(screen.getByRole("button", { name: "Loop A–B" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    audio.currentTime = 4.6;
    fireEvent.timeUpdate(audio);
    expect(audio.currentTime).toBe(1.2);
    audio.currentTime = 0.5;
    fireEvent.seeked(audio);
    expect(audio.currentTime).toBe(1.2);
    fireEvent.click(screen.getByRole("button", { name: "Clear loop" }));
    audio.currentTime = 5;
    fireEvent.timeUpdate(audio);
    expect(audio.currentTime).toBe(5);
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeDisabled();
  });

  it("rejects B before A and resets B when choosing a new start", () => {
    const audio = setup();
    selectRange(audio);
    fireEvent.click(screen.getByRole("button", { name: "Set A" }));
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeDisabled();
    audio.currentTime = 2;
    fireEvent.click(screen.getByRole("button", { name: "Set B" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Point B must be after point A",
    );
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeDisabled();
  });

  it("handles a loop ending at the file boundary and reports a playback rejection", async () => {
    const audio = setup();
    selectRange(audio);
    audio.currentTime = 10;
    fireEvent.click(screen.getByRole("button", { name: "Set B" }));
    fireEvent.click(screen.getByRole("button", { name: "Loop A–B" }));
    vi.spyOn(audio, "play").mockRejectedValue(new Error("Playback blocked"));
    fireEvent.ended(audio);
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Unable to resume the loop",
      ),
    );
    expect(audio.currentTime).toBe(1.2);
    expect(screen.getByRole("button", { name: "Loop A–B" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("clears stale markers on source reload and disables controls for failed media", () => {
    const audio = setup();
    selectRange(audio);
    fireEvent.emptied(audio);
    expect(screen.getByRole("button", { name: "Set A" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Clear loop" })).toBeDisabled();
    fireEvent.error(audio);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Audio could not be loaded",
    );
    expect(screen.getByRole("button", { name: "Loop A–B" })).toBeDisabled();
  });
});
