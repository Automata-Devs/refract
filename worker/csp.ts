import { hashPolicy, policy } from "../src/lib/csp";

const CSP = "content-security-policy";

/** Policies of pages already hashed by this isolate. The ETag changes with the page. */
const known = new Map<string, string>();

/**
 * Prebuilt pages come out of the cache as they were built, so they have no nonce: this swaps their
 * policy for one listing the hashes of their own inline scripts and styles (see src/lib/csp.ts).
 */
export async function securePrebuilt(res: Response, method: string, appUrl: string) {
  // The browser keeps the policy it stored with the page.
  if (res.status === 304) {
    const next = new Response(null, res);
    next.headers.delete(CSP);
    return next;
  }
  if (!res.headers.has("x-nextjs-prerender")) return res;
  const isPage = res.headers.get("content-type")?.startsWith("text/html");
  if (!isPage || method === "HEAD" || !res.body) {
    const next = new Response(res.body, res);
    next.headers.set(CSP, policy({}, appUrl));
    return next;
  }
  const html = await res.text();
  const etag = res.headers.get("etag");
  let csp = etag ? known.get(etag) : undefined;
  if (!csp) {
    csp = await hashPolicy(html, appUrl);
    if (etag) known.set(etag, csp);
  }
  const next = new Response(html, res);
  next.headers.set(CSP, csp);
  return next;
}
