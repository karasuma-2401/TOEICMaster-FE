"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  getWritingPracticeExercises,
  startWritingPractice,
  type WritingPracticeExerciseApi,
} from "@/features/writing/attempt-api";
import {
  primaryAction,
  secondaryAction,
  wideContainer,
} from "@/shared/components/practice/styles";
import { WritingHeader } from "./writing-header";

export function writingExerciseHref(part: number, id: string) {
  return `/writing/practice/${part}/${encodeURIComponent(id)}`;
}

export function WritingExerciseEntry({
  part,
  exerciseId,
}: {
  part: 1 | 2 | 3;
  exerciseId: string;
}) {
  const router = useRouter();
  const [exercise, setExercise] = useState<WritingPracticeExerciseApi>();
  const [error, setError] = useState("");
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function loadExercise() {
      let pageNumber = 1;
      while (!controller.signal.aborted) {
        const page = await getWritingPracticeExercises(
          part,
          pageNumber,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        const selected = page.items.find((item) => item.id === exerciseId);
        if (selected) {
          setExercise(selected);
          return;
        }
        if (
          !page.items.length ||
          pageNumber * page.pageSize >= page.totalCount
        ) {
          setError("This exercise could not be found.");
          return;
        }
        pageNumber++;
      }
    }
    void loadExercise().catch(() => {
      if (!controller.signal.aborted) setError("Unable to load this exercise.");
    });
    return () => controller.abort();
  }, [part, exerciseId]);

  async function start() {
    setStarting(true);
    setError("");
    try {
      const attempt = await startWritingPractice(exerciseId);
      router.push(`/writing/attempts/${encodeURIComponent(attempt.id)}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to start the exercise.",
      );
      setStarting(false);
    }
  }

  return (
    <>
      <WritingHeader wide />
      <main id="main-content" className={`${wideContainer} py-8`}>
        <p className="text-sm text-(--tm-ink-muted)">
          Writing practice · Part {part}
        </p>
        <h1 className="my-3 text-2xl font-bold">
          {exercise?.topic ?? "Writing exercise"}
        </h1>
        {error && (
          <p role="alert" className="my-3">
            {error}
          </p>
        )}
        {!exercise && !error && <output>Loading exercise…</output>}
        <div className="flex flex-wrap gap-3">
          <Link className={secondaryAction} href={`/writing/practice/${part}`}>
            Back to exercises
          </Link>
          {exercise && (
            <button
              className={primaryAction}
              disabled={starting}
              onClick={() => void start()}
              type="button"
            >
              {starting ? "Starting…" : "Start practice"}
            </button>
          )}
        </div>
      </main>
    </>
  );
}
