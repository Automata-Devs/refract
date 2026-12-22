CREATE TABLE "site_rating" (
	"user_id" text PRIMARY KEY NOT NULL,
	"stars" smallint NOT NULL,
	"comment" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_rating_stars" CHECK ("site_rating"."stars" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "site_rating" ADD CONSTRAINT "site_rating_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;