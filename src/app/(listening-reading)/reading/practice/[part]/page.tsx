import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { sessionCookie } from "@/features/auth/server/session";
import { isListeningReadingPart } from "@/features/listening-reading/utils/listening-reading-utils";
import { ListeningReadingPractice } from "@/features/listening-reading/components/listening-reading-library";

async function isGuestSession() {
  const session = sessionCookie({ cookies: await cookies() });
  return !session || Date.parse(session.refreshTokenExpiresAtUtc) <= Date.now();
}

export default async function ReadingPracticeRoute({
  params,
}: {
  params: Promise<{ part: string }>;
}) {
  const { part } = await params;
  if (!isListeningReadingPart("reading", part)) notFound();
  const isGuest = await isGuestSession();
  return (
    <ListeningReadingPractice
      part={part}
      skill="reading"
      notice={
        isGuest ? (
          <aside
            aria-label="Guest mode"
            className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <p className="font-semibold">Guest mode</p>
            <p className="mt-1">
              Sign in to start an exercise and save your progress.
            </p>
          </aside>
        ) : undefined
      }
    />
  );
}
