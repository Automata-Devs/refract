"use client";

import { useEffect, useState, type ReactNode } from "react";

/** The last answer, so moving between pages doesn't flash the signed-out version first. */
let last = false;
let asking: Promise<boolean> | null = null;

/** One question for the whole page, however many places need the answer. */
function ask() {
  asking ??= fetch("/api/signed-in")
    .then(async (res) => (res.ok ? (await res.json()).signedIn === true : last))
    .catch(() => last)
    .then((answer) => {
      last = answer;
      asking = null;
      return answer;
    });
  return asking;
}

/**
 * Shows `children` to signed-in people and `fallback` to everyone else. The pages around it are
 * prebuilt and the same for everyone, so they start with the fallback.
 */
export function SignedIn({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [signedIn, setSignedIn] = useState(last);
  useEffect(() => {
    let gone = false;
    void ask().then((answer) => {
      if (!gone) setSignedIn(answer);
    });
    return () => {
      gone = true;
    };
  }, []);
  return signedIn ? children : fallback;
}
