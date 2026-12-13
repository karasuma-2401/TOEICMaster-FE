"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AuthError,
  getSession,
  logout,
  refreshSession,
  type SessionState,
} from "@/features/auth/api";
import { refreshSessionLocked } from "@/shared/api/http";
import { toast } from "@/shared/ui/toast";

async function currentSession(): Promise<SessionState> {
  const state = await getSession();
  if (state.status !== "refresh_required") return state;

  let resolved: SessionState | undefined;
  await refreshSessionLocked(async () => {
    resolved = await getSession();
    if (resolved.status !== "refresh_required") return;
    try {
      resolved = { status: "authenticated", user: await refreshSession() };
    } catch (error) {
      resolved = await getSession();
      if (resolved.status === "authenticated") return;
      throw error;
    }
  });

  return resolved ?? getSession();
}

export function AccountControls() {
  const [state, setState] = useState<SessionState>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    currentSession()
      .then((value) => {
        if (active) setState(value);
      })
      .catch((reason) => {
        if (!active) return;
        if (reason instanceof AuthError && reason.status === 401)
          setState({ status: "guest" });
        else
          setError(
            reason instanceof Error
              ? reason.message
              : "Unable to verify session.",
          );
      });
    return () => {
      active = false;
    };
  }, []);

  async function signOut() {
    setPending(true);
    setError(undefined);
    try {
      await logout();
      setState({ status: "guest" });
      toast.success("Signed out.");
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Unable to sign out.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1 text-sm">
      {state?.status === "authenticated" ? (
        <div className="flex items-center gap-3">
          <span>Hello, {state.user.displayName}</span>
          <button
            className="rounded-md px-2 py-1 text-blue-700 hover:underline focus-visible:outline-2"
            disabled={pending}
            onClick={signOut}
            type="button"
          >
            {pending ? "Signing out..." : "Sign out"}
          </button>
        </div>
      ) : state?.status === "guest" || error ? (
        <div className="flex gap-3">
          <Link className="text-blue-700 hover:underline" href="/login">
            Sign in
          </Link>
          <Link className="text-blue-700 hover:underline" href="/register">
            Sign up
          </Link>
        </div>
      ) : null}
      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
