import { can, limit } from "@/config/plans";
import { RANGES, type Range } from "@/lib/analytics";
import { toCsv } from "@/lib/csv";
import { getExport } from "@/server/analytics";
import { planOf } from "@/server/billing";
import { getCurrentProfile } from "@/server/current-page";
import { requireUser } from "@/server/session";

/**
 * /dashboard/analytics/export?range=30&sheet=daily|links: the page's analytics as a CSV file,
 * for Refract Prism. Only periods the plan keeps; private (never cached).
 */
export async function GET(req: Request) {
  const user = await requireUser();
  const plan = planOf(user);
  if (!can(plan, "analyticsExport")) {
    return new Response("Downloading analytics comes with Refract Prism.", { status: 403 });
  }
  const profile = await getCurrentProfile(user.id);
  if (!profile) return new Response("Not found", { status: 404 });
  const params = new URL(req.url).searchParams;
  const asked = Number(params.get("range")) as Range;
  const range = RANGES.includes(asked) && asked <= limit(plan, "analyticsDays") ? asked : 30;
  const sheet = params.get("sheet") === "links" ? "links" : "daily";

  const data = await getExport(profile.id, range);
  const body =
    sheet === "daily"
      ? toCsv([
          ["Date (UTC)", "Views", "Unique visitors", "Link clicks"],
          ...data.daily.map((d) => [d.day, d.views, d.visitors, d.clicks]),
        ])
      : toCsv([
          ["Link", "Address", "Clicks"],
          ...data.links.map((l) => [l.title ?? "Deleted link", l.url ?? "", l.n]),
        ]);
  const day = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${profile.slug}-${sheet}-${range}d-${day}.csv"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
