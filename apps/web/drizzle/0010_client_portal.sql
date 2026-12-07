-- Neon HTTP records the migration separately from the schema changes.
-- Keep the DDL atomic and safe to retry if the journal write is interrupted.
DO $portal_migration$
BEGIN
  CREATE TABLE IF NOT EXISTS "portal_accounts" (
    "user_id" text PRIMARY KEY NOT NULL,
    "company_id" uuid NOT NULL,
    "email" text NOT NULL,
    CONSTRAINT "portal_accounts_company_id_companies_id_fk"
      FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS "portal_comments" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "decision_id" uuid NOT NULL,
    "author_id" text NOT NULL,
    "author_name" text NOT NULL,
    "by_client" boolean NOT NULL,
    "body" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "portal_comments_decision_id_project_decisions_id_fk"
      FOREIGN KEY ("decision_id") REFERENCES "public"."project_decisions"("id") ON DELETE CASCADE,
    CONSTRAINT "portal_comment_length" CHECK (length(trim("portal_comments"."body")) between 1 and 4000)
  );

  ALTER TABLE "project_decisions" ADD COLUMN IF NOT EXISTS "portal_visible" boolean DEFAULT false NOT NULL;

  ALTER TABLE "project_decisions" ADD COLUMN IF NOT EXISTS "portal_decided_at" timestamp with time zone;

  ALTER TABLE "project_decisions" ADD COLUMN IF NOT EXISTS "portal_decided_by" text;

  ALTER TABLE "project_decisions" ADD COLUMN IF NOT EXISTS "portal_decided_by_name" text;

  CREATE INDEX IF NOT EXISTS "portal_accounts_company_idx" ON "portal_accounts" USING btree ("company_id");

  CREATE INDEX IF NOT EXISTS "portal_comments_decision_date_idx" ON "portal_comments" USING btree ("decision_id","created_at");

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.project_decisions'::regclass AND conname = 'decision_portal_attribution'
  ) THEN
    ALTER TABLE "project_decisions" ADD CONSTRAINT "decision_portal_attribution" CHECK ((
            "project_decisions"."portal_decided_at" is null and "project_decisions"."portal_decided_by" is null and "project_decisions"."portal_decided_by_name" is null
          ) or (
            "project_decisions"."portal_decided_at" is not null and "project_decisions"."portal_decided_by" is not null and "project_decisions"."portal_decided_by_name" is not null
            and "project_decisions"."portal_visible" and "project_decisions"."status" in ('Approved', 'Rejected')
          ));
  END IF;
END;
$portal_migration$;
