CREATE TABLE "stores" (
	"id" serial PRIMARY KEY NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stores_color_check" CHECK ("stores"."color" in ('#C2470A', '#7A3FC4', '#17703F', '#0E7490', '#B0257A', '#8A6A00'))
);
--> statement-breakpoint
ALTER TABLE "shopping_list" ADD COLUMN "store_id" integer;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stores_tenant_id_name_idx" ON "stores" USING btree ("tenant_id",lower("name"));--> statement-breakpoint
ALTER TABLE "shopping_list" ADD CONSTRAINT "shopping_list_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Data: every distinct free-text store of a tenant becomes a row ("Fruteria" and " fruteria " are one),
-- keeping the earliest spelling and taking the palette colours in rotation.
INSERT INTO "stores" ("tenant_id", "name", "color")
SELECT
	"tenant_id",
	"name",
	(ARRAY['#C2470A', '#7A3FC4', '#17703F', '#0E7490', '#B0257A', '#8A6A00'])[
		((row_number() OVER (PARTITION BY "tenant_id" ORDER BY "first_id") - 1) % 6) + 1
	]
FROM (
	SELECT DISTINCT ON ("tenant_id", lower("name")) "tenant_id", "name", "id" AS "first_id"
	FROM (
		SELECT "tenant_id", "id", regexp_replace("store", '^\s+|\s+$', '', 'g') AS "name"
		FROM "shopping_list"
	) AS "trimmed"
	WHERE "name" <> '' AND lower("name") <> 'sin tienda'
	ORDER BY "tenant_id", lower("name"), "id"
) AS "spellings";--> statement-breakpoint
UPDATE "shopping_list" SET "store_id" = "stores"."id"
FROM "stores"
WHERE "stores"."tenant_id" = "shopping_list"."tenant_id"
	AND lower("stores"."name") = lower(regexp_replace("shopping_list"."store", '^\s+|\s+$', '', 'g'));
