import { notFound } from "next/navigation";
import { WritingExerciseEntry } from "@/features/writing/components/writing-exercise-entry";

export default async function Page({
  params,
}: {
  params: Promise<{ part: string; exerciseId: string }>;
}) {
  const { part, exerciseId } = await params;
  const number = Number(part);
  if (number !== 1 && number !== 2 && number !== 3) notFound();
  return <WritingExerciseEntry part={number} exerciseId={exerciseId} />;
}
