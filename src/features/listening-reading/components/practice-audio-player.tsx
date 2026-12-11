"use client";

import { useRef, useState } from "react";
import { formatClock } from "@/shared/ui/format-time";

const buttonClass =
  "min-h-11 rounded-lg border border-[var(--tm-border)] px-4 py-2 text-sm font-semibold text-[var(--tm-ink)] transition hover:bg-[var(--tm-surface-muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tm-ring)] disabled:cursor-not-allowed disabled:opacity-50";

function marker(time: number | null) {
  return time === null
    ? "--:--"
    : `${formatClock(time)}.${Math.floor((time % 1) * 10)}`;
}

export function PracticeAudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [ready, setReady] = useState(false);
  const [pointA, setPointA] = useState<number | null>(null);
  const [pointB, setPointB] = useState<number | null>(null);
  const [looping, setLooping] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasRange = pointA !== null && pointB !== null;

  function resetLoop() {
    setPointA(null);
    setPointB(null);
    setLooping(false);
    setError(null);
  }

  function setMarker(which: "A" | "B") {
    const audio = audioRef.current;
    if (!audio || !ready) return;
    const time = Math.max(0, Math.min(audio.currentTime, audio.duration));
    if (which === "A") {
      setPointA(time);
      setPointB(null);
      setLooping(false);
    } else {
      if (pointA === null || time <= pointA + 0.05) {
        setError(
          "Point B must be after point A. Seek forward and set B again.",
        );
        return;
      }
      setPointB(time);
      setLooping(false);
    }
    setError(null);
  }

  function keepInRange() {
    const audio = audioRef.current;
    if (audio && looping && pointA !== null && pointB !== null) {
      if (audio.currentTime >= pointB || audio.currentTime < pointA) {
        audio.currentTime = pointA;
      }
    }
  }

  async function repeatAtEnd() {
    const audio = audioRef.current;
    if (!audio || !looping || pointA === null) return;
    audio.currentTime = pointA;
    try {
      await audio.play();
    } catch {
      setLooping(false);
      setError("Unable to resume the loop. Press play to try again.");
    }
  }

  return (
    <div className="space-y-4">
      <audio
        className="w-full"
        controls
        controlsList="nodownload"
        onDurationChange={() => {
          const duration = audioRef.current?.duration;
          setReady(
            Boolean(duration && Number.isFinite(duration) && duration > 0),
          );
        }}
        onEmptied={() => {
          setReady(false);
          resetLoop();
        }}
        onEnded={() => void repeatAtEnd()}
        onError={() => {
          setReady(false);
          setLooping(false);
          setError("Audio could not be loaded. Please reload and try again.");
        }}
        onLoadedMetadata={() => {
          const duration = audioRef.current?.duration;
          setReady(
            Boolean(duration && Number.isFinite(duration) && duration > 0),
          );
        }}
        onSeeked={keepInRange}
        onTimeUpdate={keepInRange}
        preload="metadata"
        ref={audioRef}
        src={src}
      >
        <track kind="captions" />
        Your browser does not support audio playback.
      </audio>
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-[var(--tm-ink)]">
          Repeat a section (A–B)
        </legend>
        <p className="text-sm text-[var(--tm-ink-soft)]">
          Seek to the start and set A, then seek to the end and set B.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className={buttonClass}
            disabled={!ready}
            onClick={() => setMarker("A")}
            type="button"
          >
            Set A
          </button>
          <button
            className={buttonClass}
            disabled={!ready || pointA === null}
            onClick={() => setMarker("B")}
            type="button"
          >
            Set B
          </button>
          <button
            aria-pressed={looping}
            className={`${buttonClass} aria-pressed:border-[var(--tm-brand)] aria-pressed:bg-[var(--tm-brand-soft)] aria-pressed:text-[var(--tm-brand)]`}
            disabled={!ready || !hasRange}
            onClick={() => {
              if (!looping && audioRef.current && pointA !== null)
                audioRef.current.currentTime = pointA;
              setLooping(!looping);
            }}
            type="button"
          >
            Loop A–B
          </button>
          <button
            className={buttonClass}
            disabled={pointA === null}
            onClick={resetLoop}
            type="button"
          >
            Clear loop
          </button>
        </div>
        <p
          aria-live="polite"
          className="text-sm tabular-nums text-[var(--tm-ink-soft)]"
        >
          A: {marker(pointA)} · B: {marker(pointB)} · Loop{" "}
          {looping ? "on" : "off"}
        </p>
      </fieldset>
      {error && (
        <p className="text-sm text-[var(--tm-danger)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
