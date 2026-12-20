-- Account numbers ("UID #1", "UID #2", ...). Existing accounts are numbered in sign-up order; new
-- ones take the next number. Equivalent to `serial`, written out so the backfill follows created_at.
CREATE SEQUENCE IF NOT EXISTS "user_uid_seq" AS integer;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "uid" integer;--> statement-breakpoint
UPDATE "user" SET "uid" = n.rn FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS rn FROM "user") AS n WHERE "user"."id" = n."id";--> statement-breakpoint
SELECT setval('"user_uid_seq"', COALESCE((SELECT max("uid") FROM "user"), 0) + 1, false);--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "uid" SET DEFAULT nextval('"user_uid_seq"');--> statement-breakpoint
ALTER TABLE "user" ALTER COLUMN "uid" SET NOT NULL;--> statement-breakpoint
ALTER SEQUENCE "user_uid_seq" OWNED BY "user"."uid";--> statement-breakpoint
ALTER TABLE "user" ADD CONSTRAINT "user_uid_unique" UNIQUE("uid");
