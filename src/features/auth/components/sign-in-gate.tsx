"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { getSession } from "@/features/auth/api";
import { authUrl } from "@/features/auth/protected-routes";
import { refreshSessionLocked } from "@/shared/api/http";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import {
  primaryAction,
  secondaryAction,
} from "@/shared/components/practice/styles";

export function SignInDialog({
  destination,
  onClose,
}: {
  destination: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={destination !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent size="sm">
        <DialogTitle>Sign in to continue</DialogTitle>
        <DialogDescription>
          Sign in to use this feature and save your progress.
        </DialogDescription>
        <DialogFooter>
          <button type="button" className={secondaryAction} onClick={onClose}>
            Cancel
          </button>
          <Link
            className={primaryAction}
            href={authUrl("/login", destination ?? "/")}
          >
            Sign in
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function useSignInGate() {
  const [destination, setDestination] = useState<string | null>(null);
  const checking = useRef(false);

  async function requireSignIn(href: string, proceed: () => void) {
    if (checking.current) return;
    checking.current = true;
    try {
      const session = await getSession();
      if (session.status === "guest") {
        setDestination(href);
        return;
      }
      if (session.status === "refresh_required") await refreshSessionLocked();
    } catch {
      setDestination(href);
      return;
    } finally {
      checking.current = false;
    }
    proceed();
  }

  return {
    requireSignIn,
    dialog: (
      <SignInDialog
        destination={destination}
        onClose={() => setDestination(null)}
      />
    ),
  };
}

export function SignedInLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const { requireSignIn, dialog } = useSignInGate();
  return (
    <>
      <Link
        href={href}
        className={className}
        prefetch={false}
        onNavigate={(event) => {
          event.preventDefault();
          void requireSignIn(href, () => router.push(href));
        }}
      >
        {children}
      </Link>
      {dialog}
    </>
  );
}
