"use client";

import { useEffect } from "react";

/** Reports one page view. Sends only the profile id and the referring page; no cookies. */
export function ViewBeacon({ profileId }: { profileId: string }) {
  useEffect(() => {
    const fromQr = new URLSearchParams(location.search).get("s") === "qr";
    const payload = JSON.stringify({ p: profileId, r: fromQr ? "qr" : document.referrer });
    const blob = new Blob([payload], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/e", blob)) {
      void fetch("/api/e", { method: "POST", body: payload, keepalive: true }).catch(() => {});
    }
  }, [profileId]);
  return null;
}
