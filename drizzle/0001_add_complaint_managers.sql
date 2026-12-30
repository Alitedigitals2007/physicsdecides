--> statement-breakpoint
CREATE TABLE "complaint_managers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"election_id" uuid,
	"assigned_by" uuid NOT NULL,
	"assigned_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "complaint_managers_user_id_platform_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."platform_users"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "complaint_managers_election_id_elections_id_fk" FOREIGN KEY ("election_id") REFERENCES "public"."elections"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "complaint_managers_assigned_by_platform_users_id_fk" FOREIGN KEY ("assigned_by") REFERENCES "public"."platform_users"("id") ON DELETE no action ON UPDATE no action
);
