import "server-only";
import { and, count, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { auditLog } from "@/db/schema";

export async function audit(
  actorId: string,
  action: string,
  target?: { type: string; id: string },
  metadata: Record<string, unknown> = {},
) {
  await db()
    .insert(auditLog)
    .values({ actorId, action, targetType: target?.type, targetId: target?.id, metadata });
}

export async function recentActions(actorId: string, action: string, sinceMs: number) {
  const [row] = await db()
    .select({ n: count() })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.actorId, actorId),
        eq(auditLog.action, action),
        gt(auditLog.createdAt, new Date(Date.now() - sinceMs)),
      ),
    );
  return row?.n ?? 0;
}
