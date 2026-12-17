"use client";

import { useCallback, useEffect, useState } from "react";
import {
  archiveWritingExercise,
  createWritingExercise,
  exerciseDtoToQuestion,
  importWritingExerciseFile,
  listWritingExercises,
  toApiDifficulty,
  updateWritingExercise,
  uploadWritingImage,
  type WritingExerciseInput,
  type WritingImportPreview,
} from "@/features/writing/admin-api";
import {
  createQuestionId,
  type AdminWritingQuestion,
  type QuestionFilter,
  type WritingQuestionStatus,
} from "@/features/writing/admin-types";
import {
  AdminNotice,
  AdminPageHeader,
} from "@/features/admin/components/content/admin-page-header";
import { AdminPartRouteTabs } from "@/features/admin/components/content/admin-part-route-tabs";
import { ContentTabs } from "@/features/admin/components/content/content-tabs";
import type { WritingDifficulty, WritingPart } from "@/features/writing/types";
import {
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { AdminWritingPrompt } from "./admin-writing-prompt";

const parts: WritingPart[] = [1, 2, 3];
const difficulties: Array<WritingDifficulty | "ALL"> = [
  "ALL",
  "Easy",
  "Medium",
  "Hard",
];
const statuses: Array<WritingQuestionStatus | "ALL"> = [
  "ALL",
  "PUBLISHED",
  "DRAFT",
  "ARCHIVED",
];
const statusLabel: Record<WritingQuestionStatus, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  ARCHIVED: "Archived",
};

function ExerciseThumbnail({ id, alt }: { id?: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!id || failed)
    return (
      <span className="grid h-14 w-20 shrink-0 place-items-center rounded-lg bg-stone-100 text-xs text-stone-500">
        No image
      </span>
    );
  return (
    // eslint-disable-next-line @next/next/no-img-element -- Admin media uses the authenticated proxy.
    <img
      alt={alt || "Prompt image"}
      className="h-14 w-20 shrink-0 rounded-lg bg-stone-100 object-contain"
      loading="lazy"
      onError={() => setFailed(true)}
      src={`/api/admin/writing/media/${encodeURIComponent(id)}`}
    />
  );
}

type Draft = {
  id: string;
  version: number | null;
  part: WritingPart;
  code: string;
  topic: string;
  difficulty: WritingDifficulty;
  status: WritingQuestionStatus;
  rubricNotes: string;
  modelAnswer: string;
  imageName: string;
  imageAssetId: string | null;
  imageAlt: string;
  keywordOne: string;
  keywordTwo: string;
  sender: string;
  recipient: string;
  subject: string;
  emailBody: string;
  directions: string;
  prompt: string;
  minimumWordCount: number;
  outline: string;
};

function toDraft(
  question?: AdminWritingQuestion,
  part: WritingPart = 1,
): Draft {
  const base = {
    id: question?.id ?? createQuestionId(part),
    version: question?.version ?? null,
    part: question?.part ?? part,
    code: question?.code ?? `WP${part}-NEW`,
    topic: question?.topic ?? "Work",
    difficulty: question?.difficulty ?? "Easy",
    status: question?.status ?? "DRAFT",
    rubricNotes: question?.rubricNotes ?? "",
    modelAnswer: question?.modelAnswer ?? "",
    imageName: "",
    imageAssetId: null,
    imageAlt: "",
    keywordOne: "",
    keywordTwo: "",
    sender: "",
    recipient: "",
    subject: "",
    emailBody: "",
    directions: "",
    prompt: "",
    minimumWordCount: 300,
    outline: "",
  };
  if (!question) return base;
  if (question.part === 1)
    return {
      ...base,
      imageName: question.imageName,
      imageAssetId: question.imageAssetId ?? null,
      imageAlt: question.imageAlt,
      keywordOne: question.keywordOne,
      keywordTwo: question.keywordTwo,
    };
  if (question.part === 2)
    return {
      ...base,
      sender: question.sender,
      recipient: question.recipient,
      subject: question.subject,
      emailBody: question.emailBody,
      directions: question.directions,
    };
  return {
    ...base,
    prompt: question.prompt,
    minimumWordCount: question.minimumWordCount,
    outline: question.outline,
  };
}

async function saveDraft(draft: Draft, imageFile: File | null) {
  const base = {
    id: draft.id,
    code: draft.code.trim(),
    topic: draft.topic.trim(),
    difficulty: draft.difficulty,
    status: draft.status,
    updatedAtLabel: "Just updated",
    rubricNotes: draft.rubricNotes.trim(),
    modelAnswer: draft.modelAnswer.trim(),
  };
  const question: AdminWritingQuestion =
    draft.part === 1
      ? {
          ...base,
          part: 1,
          imageName: draft.imageName,
          imageAlt: draft.imageAlt,
          keywordOne: draft.keywordOne,
          keywordTwo: draft.keywordTwo,
        }
      : draft.part === 2
        ? {
            ...base,
            part: 2,
            sender: draft.sender,
            recipient: draft.recipient,
            subject: draft.subject,
            emailBody: draft.emailBody,
            directions: draft.directions,
          }
        : {
            ...base,
            part: 3,
            prompt: draft.prompt,
            minimumWordCount: draft.minimumWordCount,
            outline: draft.outline,
          };
  if (!question.code || !question.topic)
    return "Exercise code and topic are required.";
  if (
    question.part === 1 &&
    (!question.imageName || !question.keywordOne || !question.keywordTwo)
  )
    return "Part 1 requires an image and two keywords.";
  if (
    question.part === 2 &&
    (!question.sender ||
      !question.recipient ||
      !question.subject ||
      !question.emailBody ||
      !question.directions)
  )
    return "Part 2 requires the complete prompt email and response directions.";
  if (
    question.part === 3 &&
    (!question.prompt || question.minimumWordCount < 1)
  )
    return "Part 3 requires a prompt and minimum word count.";
  const imageAlt = draft.imageAlt.trim();
  if (draft.part === 1 && !imageAlt) return "Enter image alt text.";
  if (imageAlt.length > 300)
    return "Image alt text must be 300 characters or fewer.";
  const uploaded = imageFile ? await uploadWritingImage(imageFile) : null;
  const input: WritingExerciseInput = {
    part: draft.part,
    code: base.code,
    topic: base.topic,
    difficulty: toApiDifficulty(draft.difficulty),
    status: draft.status,
    rubricNotes: base.rubricNotes,
    modelAnswer: base.modelAnswer,
    imageAssetId: uploaded?.id ?? draft.imageAssetId,
    imageAlt: imageAlt || null,
    keywordOne: draft.keywordOne || null,
    keywordTwo: draft.keywordTwo || null,
    sender: draft.sender || null,
    recipient: draft.recipient || null,
    subject: draft.subject || null,
    emailBody: draft.emailBody || null,
    directions: draft.directions || null,
    prompt: draft.prompt || null,
    minimumWordCount: draft.part === 3 ? draft.minimumWordCount : null,
    outline: draft.outline || null,
  };
  if (draft.version === null) await createWritingExercise(input);
  else await updateWritingExercise(draft.id, draft.version, input);
  return null;
}

function Drawer({
  initial,
  onClose,
  onSaved,
}: {
  initial: Draft;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const update = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const input = (
    label: string,
    key: keyof Draft,
    area = false,
    number = false,
  ) => (
    <label className="block text-sm font-semibold">
      {label}
      <>
        {area ? (
          <textarea
            className="mt-1.5 min-h-24 w-full rounded-xl border border-[var(--admin-border)] p-3 font-normal"
            onChange={(e) => update(key, e.target.value as never)}
            value={draft[key] as string}
          />
        ) : (
          <input
            className="mt-1.5 h-11 w-full rounded-xl border border-[var(--admin-border)] px-3 font-normal"
            min={number ? 1 : undefined}
            required={key === "imageAlt"}
            onChange={(e) =>
              update(
                key,
                (number ? Number(e.target.value) : e.target.value) as never,
              )
            }
            type={number ? "number" : "text"}
            value={draft[key] as string | number}
          />
        )}
      </>
    </label>
  );
  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open
    >
      <DialogContent
        className="flex flex-col p-0"
        closeLabel="Close exercise form"
        size="lg"
        variant="drawer"
      >
        <DialogTitle className="sr-only">Writing exercise form</DialogTitle>
        <DialogDescription className="sr-only">
          Create or edit a Writing Part {draft.part} exercise.
        </DialogDescription>
        <header className="flex justify-between border-b border-[var(--admin-border)] p-6 pr-14">
          <div>
            <p className="text-xs font-bold text-[var(--admin-brand-red)]">
              WRITING PART {draft.part}
            </p>
            <h2 className="mt-1 text-xl font-bold">Edit or add exercise</h2>
          </div>
        </header>
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {input("Exercise code *", "code")}
            {input("Topic *", "topic")}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Difficulty
              <select
                className="mt-1.5 h-11 w-full rounded-xl border border-[var(--admin-border)] px-3 font-normal"
                onChange={(e) =>
                  update("difficulty", e.target.value as WritingDifficulty)
                }
                value={draft.difficulty}
              >
                {difficulties.slice(1).map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold">
              Status
              <select
                className="mt-1.5 h-11 w-full rounded-xl border border-[var(--admin-border)] px-3 font-normal"
                onChange={(e) =>
                  update("status", e.target.value as WritingQuestionStatus)
                }
                value={draft.status}
              >
                {(
                  ["PUBLISHED", "DRAFT", "ARCHIVED"] as WritingQuestionStatus[]
                ).map((item) => (
                  <option key={item} value={item}>
                    {statusLabel[item]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {draft.part === 1 && (
            <>
              <label className="block cursor-pointer rounded-xl border-2 border-dashed border-orange-300 bg-orange-50 p-4 text-sm font-bold text-[var(--admin-brand-red)]">
                Prompt image *
                <span className="mt-1 block font-normal text-[var(--admin-muted)]">
                  {draft.imageName || "Choose a JPG/PNG image, max 5MB"}
                </span>
                <input
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setImageFile(file);
                    if (file) update("imageName", file.name);
                  }}
                  type="file"
                />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                {input("Keyword 1 *", "keywordOne")}
                {input("Keyword 2 *", "keywordTwo")}
              </div>
              {input("Image alt text *", "imageAlt")}
            </>
          )}
          {draft.part === 2 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                {input("From *", "sender")}
                {input("To *", "recipient")}
              </div>
              {input("Subject *", "subject")}
              {input("Email body *", "emailBody", true)}
              {input("Response directions *", "directions", true)}
            </>
          )}
          {draft.part === 3 && (
            <>
              {input("Essay prompt *", "prompt", true)}
              {input("Minimum word count *", "minimumWordCount", false, true)}
              {input("Suggested outline", "outline", true)}
            </>
          )}
          {input("Rubric", "rubricNotes", true)}
          {input("Internal reference answer (optional)", "modelAnswer", true)}
          {error && (
            <p
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              role="alert"
            >
              {error}
            </p>
          )}
        </div>
        <footer className="flex justify-end gap-3 border-t border-[var(--admin-border)] p-5">
          <button
            className="rounded-lg border border-[var(--admin-border)] px-4 py-2 text-sm font-bold"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="rounded-lg px-4 py-2 text-sm font-bold text-white"
            disabled={saving}
            onClick={() => {
              setSaving(true);
              void saveDraft(draft, imageFile)
                .then((nextError) => {
                  if (nextError) setError(nextError);
                  else onSaved();
                })
                .catch((cause: unknown) =>
                  setError(
                    cause instanceof Error
                      ? cause.message
                      : "Could not save exercise.",
                  ),
                )
                .finally(() => setSaving(false));
            }}
            style={{ background: "var(--admin-brand-gradient)" }}
            type="button"
          >
            {saving ? "Saving…" : "Save exercise"}
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

function Preview({
  question,
  onClose,
}: {
  question: AdminWritingQuestion;
  onClose: () => void;
}) {
  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open
    >
      <DialogContent
        className="max-w-xl rounded-2xl p-6"
        closeLabel="Close preview"
        size="lg"
        variant="modal"
      >
        <DialogTitle className="sr-only">Preview exercise</DialogTitle>
        <DialogDescription className="sr-only">
          Preview of Writing Part {question.part} exercise {question.code}.
        </DialogDescription>
        <div className="pr-10">
          <p className="text-xs font-bold text-[var(--admin-brand-red)]">
            USER VIEW · PART {question.part}
          </p>
          <h2 className="mt-1 text-xl font-bold">{question.code}</h2>
        </div>
        <div className="mt-5 rounded-xl bg-[var(--admin-surface-muted)] p-5">
          <AdminWritingPrompt question={question} />
        </div>
        <button
          className="mt-5 rounded-lg px-4 py-2 text-sm font-bold text-white"
          onClick={onClose}
          style={{ background: "var(--admin-brand-gradient)" }}
          type="button"
        >
          Close
        </button>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({
  part,
  onClose,
  onImported,
}: {
  part: WritingPart;
  onClose: () => void;
  onImported: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<WritingImportPreview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [imageId, setImageId] = useState("");
  const checkFile = async (selected: File) => {
    setFile(selected);
    setPreview(null);
    setBusy(true);
    try {
      const result = await importWritingExerciseFile(part, selected, true);
      if (typeof result === "number")
        throw new Error("Invalid validation response.");
      setPreview(result);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not validate file.",
      );
    } finally {
      setBusy(false);
    }
  };
  const commit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      await importWritingExerciseFile(part, file, false);
      onImported();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not import exercises.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
      open
    >
      <DialogContent
        className="max-w-xl rounded-2xl p-0"
        closeLabel="Close import"
        size="lg"
        variant="modal"
      >
        <DialogTitle className="sr-only">Import Writing Excel</DialogTitle>
        <header className="border-b border-[var(--admin-border)] p-6 pr-14">
          <h2 className="text-xl font-bold">Import Writing Part {part}</h2>
          <DialogDescription className="mt-1 text-sm text-[var(--admin-muted)]">
            Use the Excel template for this Part.
          </DialogDescription>
        </header>
        <div className="p-6">
          <a
            className="mb-3 inline-flex rounded text-sm font-semibold text-[var(--admin-ink-soft)] underline decoration-[var(--admin-border)] underline-offset-4 hover:text-[var(--admin-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-brand-red)]"
            download
            href={`/templates/writing-part-${part}-import-template.xlsx`}
          >
            Download Excel template
          </a>
          <p className="mb-3 text-xs text-[var(--admin-muted)]">
            Required columns: Code, Topic, Difficulty, Status,{" "}
            {part === 1
              ? "ImageAssetId, ImageAlt, KeywordOne, KeywordTwo"
              : part === 2
                ? "Sender, Recipient, Subject, EmailBody, Directions"
                : "Prompt, MinimumWordCount"}
            . RubricNotes and ModelAnswer are optional.
            {part === 3 && " Outline is also optional."}
          </p>
          {part === 1 && (
            <label className="mb-4 block text-sm font-semibold">
              Upload image to get ImageAssetId
              <input
                className="mt-1 block w-full text-sm"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  if (!selected) return;
                  setBusy(true);
                  void uploadWritingImage(selected)
                    .then((asset) => {
                      setImageId(asset.id);
                      setError("");
                    })
                    .catch((cause: unknown) =>
                      setError(
                        cause instanceof Error
                          ? cause.message
                          : "Could not upload image.",
                      ),
                    )
                    .finally(() => setBusy(false));
                }}
              />
              {imageId && (
                <span className="mt-1 block break-all text-xs">
                  ImageAssetId: {imageId}
                </span>
              )}
            </label>
          )}
          {!preview ? (
            <label className="block cursor-pointer rounded-xl border-2 border-dashed border-orange-300 bg-orange-50 p-10 text-center">
              <b className="text-[var(--admin-brand-red)]">
                Choose an .xlsx file to preview
              </b>
              <span className="mt-2 block text-sm text-[var(--admin-muted)]">
                Max 10MB
              </span>
              <input
                accept=".xlsx"
                className="sr-only"
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  if (selected) void checkFile(selected);
                }}
                type="file"
              />
            </label>
          ) : (
            <div className="space-y-3">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] overflow-hidden rounded-xl border border-[var(--admin-border)] text-left text-sm">
                  <thead className="bg-[var(--admin-surface-muted)]">
                    <tr>
                      <th className="p-3">Row</th>
                      <th className="p-3">Code</th>
                      <th className="p-3">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((row) => (
                      <tr key={row.rowNumber}>
                        <td className="border-t border-[var(--admin-border)] p-3">
                          {row.rowNumber}
                        </td>
                        <td className="border-t border-[var(--admin-border)]">
                          {row.code ?? "-"}
                        </td>
                        <td
                          className={
                            row.isValid
                              ? "border-t border-[var(--admin-border)] text-emerald-700"
                              : "border-t border-[var(--admin-border)] text-red-700"
                          }
                        >
                          {row.isValid ? "Valid" : row.errors.join(" ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                className="text-sm font-semibold text-orange-700 underline underline-offset-4"
                onClick={() => {
                  setFile(null);
                  setPreview(null);
                  setError("");
                }}
              >
                Choose another file
              </button>
            </div>
          )}
          {busy && <p className="mt-3 text-sm">Processing file…</p>}
          {error && (
            <p className="mt-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className="flex justify-end gap-3 border-t border-[var(--admin-border)] p-5">
          <button
            className="rounded-lg border border-[var(--admin-border)] px-4 py-2 text-sm font-bold"
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className="rounded-lg px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            disabled={
              !preview ||
              preview.invalidRowCount > 0 ||
              preview.validRowCount === 0 ||
              busy
            }
            onClick={() => void commit()}
            style={{ background: "var(--admin-brand-gradient)" }}
            type="button"
          >
            Import exercises
          </button>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

export function AdminWritingContentPage({
  part,
}: {
  part?: WritingPart;
} = {}) {
  const [revision, setRevision] = useState(0);
  const [filter, setFilter] = useState<QuestionFilter>({
    part: part ?? 1,
    query: "",
    difficulty: "ALL",
    status: "ALL",
    page: 1,
    pageSize: 5,
  });
  const [drawer, setDrawer] = useState<Draft | null>(null);
  const [preview, setPreview] = useState<AdminWritingQuestion | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [archiving, setArchiving] = useState<AdminWritingQuestion | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [items, setItems] = useState<AdminWritingQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      try {
        const result = await listWritingExercises(
          {
            part: filter.part,
            query: filter.query,
            difficulty:
              filter.difficulty === "ALL"
                ? undefined
                : toApiDifficulty(filter.difficulty),
            status: filter.status,
            pageNumber: filter.page,
            pageSize: filter.pageSize,
          },
          signal,
        );
        setItems(result.items.map(exerciseDtoToQuestion));
        setTotal(result.totalCount);
        setLoadError("");
      } catch (cause) {
        if (!signal?.aborted)
          setLoadError(
            cause instanceof Error
              ? cause.message
              : "Could not load exercises.",
          );
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [filter],
  );
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => void load(controller.signal), 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [load, revision]);
  const pages = Math.max(1, Math.ceil(total / filter.pageSize));
  const page = filter.page;
  const resetPage = (next: Partial<QuestionFilter>) =>
    setFilter((current) => ({ ...current, ...next, page: 1 }));
  return (
    <div>
      <AdminPageHeader
        actions={
          <>
            <button
              className="h-11 rounded-lg border border-[var(--admin-border)] px-4 text-sm font-bold"
              onClick={() => setImportOpen(true)}
              type="button"
            >
              ⇧ Import Excel
            </button>
            <button
              className="h-11 rounded-lg px-4 text-sm font-bold text-white"
              onClick={() => setDrawer(toDraft(undefined, filter.part))}
              style={{ background: "var(--admin-brand-gradient)" }}
              type="button"
            >
              + Add exercise
            </button>
          </>
        }
        description={
          part
            ? `Create, search, preview, and manage Writing Part ${part} exercises.`
            : "Create, search, preview, and manage exercises by Part."
        }
        title={part ? `Writing Part ${part}` : "Writing Exercise Bank"}
      />
      <ContentTabs section="content" skill="writing" />
      {part && <AdminPartRouteTabs activePart={part} skill="writing" />}
      {notice && <AdminNotice>{notice}</AdminNotice>}
      {loadError && (
        <p className="mt-4 text-sm text-red-700" role="alert">
          {loadError}
        </p>
      )}
      {!part && (
        <div className="mt-6 flex gap-2">
          {parts.map((part) => (
            <button
              className={`rounded-lg px-4 py-2 text-sm font-bold ${part === filter.part ? "bg-[var(--admin-nav-active)] text-[var(--admin-brand-red)]" : "bg-[var(--admin-surface-muted)] text-[var(--admin-muted)]"}`}
              key={part}
              onClick={() => resetPage({ part })}
              type="button"
            >
              Part {part}
            </button>
          ))}
        </div>
      )}
      <section className="mt-4 overflow-hidden rounded-2xl border border-[var(--admin-border)] bg-[var(--admin-surface)]">
        <div className="grid gap-3 border-b border-[var(--admin-border)] p-4 lg:grid-cols-[1fr_11rem_11rem]">
          <input
            aria-label="Search Writing exercises"
            className="h-11 rounded-xl border border-[var(--admin-border)] px-3 text-sm"
            onChange={(e) => resetPage({ query: e.target.value })}
            placeholder="Search by code or topic..."
            value={filter.query}
          />
          <select
            aria-label="Filter by difficulty"
            className="h-11 rounded-xl border border-[var(--admin-border)] px-3 text-sm"
            onChange={(e) =>
              resetPage({
                difficulty: e.target.value as QuestionFilter["difficulty"],
              })
            }
            value={filter.difficulty}
          >
            {difficulties.map((item) => (
              <option key={item} value={item}>
                {item === "ALL" ? "Difficulty: All" : item}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            className="h-11 rounded-xl border border-[var(--admin-border)] px-3 text-sm"
            onChange={(e) =>
              resetPage({ status: e.target.value as QuestionFilter["status"] })
            }
            value={filter.status}
          >
            {statuses.map((item) => (
              <option key={item} value={item}>
                {item === "ALL" ? "Status: All" : statusLabel[item]}
              </option>
            ))}
          </select>
        </div>
        {loading ? (
          <p className="p-8 text-center text-sm">Loading exercises…</p>
        ) : items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-[var(--admin-surface-muted)] text-xs text-[var(--admin-muted)]">
                <tr>
                  <th className="p-4">CODE</th>
                  <th className="p-4">CONTENT</th>
                  <th className="p-4">TOPIC</th>
                  <th className="p-4">DIFFICULTY</th>
                  <th className="p-4">STATUS</th>
                  <th className="whitespace-nowrap p-4 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {items.map((question) => (
                  <tr
                    className="border-t border-[var(--admin-border)]"
                    key={question.id}
                  >
                    <td className="p-4 font-bold text-[var(--admin-brand-red)]">
                      {question.code}
                    </td>
                    <td className="p-4 font-semibold">
                      {question.part === 1 ? (
                        <div className="flex items-center gap-3">
                          <ExerciseThumbnail
                            key={question.imageAssetId}
                            id={question.imageAssetId}
                            alt={question.imageAlt}
                          />
                          <div className="flex flex-wrap gap-1.5">
                            {[question.keywordOne, question.keywordTwo].map(
                              (word, index) => (
                                <span
                                  className="rounded-full bg-orange-50 px-2.5 py-1 text-xs text-orange-800"
                                  key={index}
                                >
                                  {word}
                                </span>
                              ),
                            )}
                          </div>
                        </div>
                      ) : question.part === 2 ? (
                        question.subject
                      ) : (
                        question.prompt
                      )}
                    </td>
                    <td className="p-4">{question.topic}</td>
                    <td className="p-4">{question.difficulty}</td>
                    <td className="p-4">
                      <span
                        className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${question.status === "PUBLISHED" ? "bg-emerald-50 text-emerald-700" : question.status === "DRAFT" ? "bg-amber-50 text-amber-700" : "bg-stone-100 text-stone-600"}`}
                      >
                        {statusLabel[question.status]}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-4 text-right">
                      <button
                        className="min-h-9 rounded-md px-2 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-orange-600"
                        onClick={() => setPreview(question)}
                        type="button"
                      >
                        View
                      </button>
                      <button
                        className="min-h-9 rounded-md px-2 text-[var(--admin-brand-red)] hover:bg-orange-50 focus-visible:outline-2 focus-visible:outline-orange-600"
                        onClick={() => setDrawer(toDraft(question))}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        className="min-h-9 rounded-md px-2 text-red-700 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-700"
                        onClick={() => {
                          if (question.version) setArchiving(question);
                        }}
                        type="button"
                      >
                        Archive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-14 text-center">
            <b>No matching exercises found</b>
            <button
              className="ml-3 text-sm font-bold text-[var(--admin-brand-red)] underline"
              onClick={() =>
                setFilter((current) => ({
                  ...current,
                  query: "",
                  difficulty: "ALL",
                  status: "ALL",
                  page: 1,
                }))
              }
              type="button"
            >
              Clear filters
            </button>
          </div>
        )}
        <footer className="flex items-center justify-between border-t border-[var(--admin-border)] p-4 text-xs text-[var(--admin-muted)]">
          <span>
            {total} {total === 1 ? "exercise" : "exercises"}
          </span>
          <div className="flex gap-2">
            <button
              aria-label="Previous page"
              className="size-8 rounded border border-[var(--admin-border)] disabled:opacity-40"
              disabled={page <= 1}
              onClick={() =>
                setFilter((current) => ({ ...current, page: page - 1 }))
              }
              type="button"
            >
              ‹
            </button>
            <span className="grid size-8 place-items-center rounded bg-[var(--admin-nav-active)] font-bold text-[var(--admin-brand-red)]">
              {page}
            </span>
            <button
              aria-label="Next page"
              className="size-8 rounded border border-[var(--admin-border)] disabled:opacity-40"
              disabled={page >= pages}
              onClick={() =>
                setFilter((current) => ({ ...current, page: page + 1 }))
              }
              type="button"
            >
              ›
            </button>
          </div>
        </footer>
      </section>
      {drawer && (
        <Drawer
          initial={drawer}
          onClose={() => setDrawer(null)}
          onSaved={() => {
            setDrawer(null);
            setRevision((v) => v + 1);
            setNotice("Exercise saved.");
          }}
        />
      )}
      {preview && (
        <Preview onClose={() => setPreview(null)} question={preview} />
      )}
      {importOpen && (
        <ImportDialog
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setImportOpen(false);
            setRevision((value) => value + 1);
            setNotice("Exercises imported successfully.");
          }}
          part={filter.part}
        />
      )}
      {archiving && (
        <ConfirmDialog
          cancelLabel="Cancel"
          confirmDisabled={archiveBusy}
          confirmLabel={archiveBusy ? "Archiving…" : "Archive"}
          description="This exercise will be moved to Archived status."
          destructive
          onCancel={() => {
            if (!archiveBusy) setArchiving(null);
          }}
          onConfirm={() => {
            if (!archiving.version) return;
            setArchiveBusy(true);
            void archiveWritingExercise(archiving.id, archiving.version)
              .then(() => {
                setArchiving(null);
                setRevision((v) => v + 1);
                setNotice("Exercise archived.");
              })
              .catch((cause: unknown) => {
                setArchiving(null);
                setLoadError(
                  cause instanceof Error
                    ? cause.message
                    : "Could not archive exercise.",
                );
              })
              .finally(() => setArchiveBusy(false));
          }}
          title={`Archive ${archiving.code}?`}
        />
      )}
    </div>
  );
}
