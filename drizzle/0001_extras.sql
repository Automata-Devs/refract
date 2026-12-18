ALTER TYPE "public"."block_type" ADD VALUE 'image';--> statement-breakpoint
ALTER TYPE "public"."block_type" ADD VALUE 'gallery';--> statement-breakpoint
ALTER TYPE "public"."block_type" ADD VALUE 'countdown';--> statement-breakpoint
ALTER TYPE "public"."block_type" ADD VALUE 'divider';--> statement-breakpoint
ALTER TYPE "public"."block_type" ADD VALUE 'faq';--> statement-breakpoint
ALTER TYPE "public"."block_type" ADD VALUE 'card';--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "details" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "profile" ADD COLUMN "badges" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "block_code_idx" ON "block" USING btree (lower("data"->>'code')) WHERE "block"."data" ? 'code';