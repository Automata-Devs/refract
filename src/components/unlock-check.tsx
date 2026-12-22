"use client";

import { useState } from "react";
import { HumanCheck } from "./human-check";

/**
 * Cloudflare's check inside a password form, once there were a few wrong tries. A proof works
 * once: give it a new `key` for every try.
 */
export function UnlockCheck({ siteKey }: { siteKey: string | null }) {
  const [token, setToken] = useState("");
  return (
    <>
      <input type="hidden" name="human" value={token} />
      <HumanCheck siteKey={siteKey} action="unlock" onToken={setToken} />
    </>
  );
}
