import "server-only";
import { after } from "next/server";
import { readLinkAccess, withUtm } from "@/lib/validation/link-access";
import { recordEvent } from "./analytics";
import { claimClick } from "./link-access";
import type { getLinkTarget } from "./profiles";

type Target = NonNullable<Awaited<ReturnType<typeof getLinkTarget>>>;

/**
 * The last step of every click, whether straight through /go or after unlocking: takes a click
 * from the link's limit (if it has one), records it after the response, and returns where to go.
 * Null when the limit is used up.
 */
export async function completeClick(headers: Headers, blockId: string, target: Target) {
  const access = target.type === "link" ? readLinkAccess(target.data) : null;
  if (access?.maxClicks != null && !(await claimClick(blockId))) return null;
  after(() =>
    recordEvent({
      type: "click",
      headers,
      profileId: target.profileId,
      ownerId: target.ownerId,
      blockId,
    }).catch((error) => console.error("click not recorded", error)),
  );
  return withUtm(target.url!, access?.utm ?? null);
}
