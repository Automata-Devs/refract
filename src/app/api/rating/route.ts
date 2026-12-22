import { connection } from "next/server";
import { siteScore } from "@/server/ratings";

/** The members' average, for the prebuilt homepage. Null until enough of them have rated. */
export async function GET() {
  await connection();
  const score = await siteScore().catch((e) => {
    console.error("ratings: no score", e instanceof Error ? e.message : e);
    return null;
  });
  return Response.json({ score }, { headers: { "Cache-Control": "public, max-age=300" } });
}
