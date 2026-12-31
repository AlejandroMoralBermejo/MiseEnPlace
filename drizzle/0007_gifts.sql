CREATE TABLE "gift_occasions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"date" date,
	"honoree_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_occasions_kind_check" CHECK ("gift_occasions"."kind" in ('general', 'birthday', 'secret_santa')),
	CONSTRAINT "gift_occasions_honoree_check" CHECK (("gift_occasions"."kind" = 'birthday') = ("gift_occasions"."honoree_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "gift_participants" (
	"occasion_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"recipient_id" uuid,
	CONSTRAINT "gift_participants_occasion_id_user_id_pk" PRIMARY KEY("occasion_id","user_id"),
	CONSTRAINT "gift_participants_recipient_check" CHECK ("gift_participants"."recipient_id" <> "gift_participants"."user_id")
);
--> statement-breakpoint
CREATE TABLE "gift_picks" (
	"wish_id" uuid PRIMARY KEY NOT NULL,
	"occasion_id" uuid NOT NULL,
	"picker_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wishes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"price" double precision,
	"url" text,
	"photo_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishes_kind_check" CHECK ("wishes"."kind" in ('wanted', 'avoid')),
	CONSTRAINT "wishes_url_check" CHECK ("wishes"."url" ~* '^https?://')
);
--> statement-breakpoint
ALTER TABLE "gift_occasions" ADD CONSTRAINT "gift_occasions_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_occasions" ADD CONSTRAINT "gift_occasions_honoree_id_users_id_fk" FOREIGN KEY ("honoree_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_occasions" ADD CONSTRAINT "gift_occasions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_participants" ADD CONSTRAINT "gift_participants_occasion_id_gift_occasions_id_fk" FOREIGN KEY ("occasion_id") REFERENCES "public"."gift_occasions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_participants" ADD CONSTRAINT "gift_participants_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_participants" ADD CONSTRAINT "gift_participants_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_picks" ADD CONSTRAINT "gift_picks_wish_id_wishes_id_fk" FOREIGN KEY ("wish_id") REFERENCES "public"."wishes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_picks" ADD CONSTRAINT "gift_picks_occasion_id_gift_occasions_id_fk" FOREIGN KEY ("occasion_id") REFERENCES "public"."gift_occasions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_picks" ADD CONSTRAINT "gift_picks_picker_id_users_id_fk" FOREIGN KEY ("picker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wishes" ADD CONSTRAINT "wishes_photo_id_uploads_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."uploads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gift_occasions_tenant_id_idx" ON "gift_occasions" USING btree ("tenant_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gift_participants_recipient_idx" ON "gift_participants" USING btree ("occasion_id","recipient_id");--> statement-breakpoint
CREATE INDEX "gift_picks_occasion_id_idx" ON "gift_picks" USING btree ("occasion_id");--> statement-breakpoint
CREATE INDEX "gift_picks_picker_id_idx" ON "gift_picks" USING btree ("picker_id");--> statement-breakpoint
CREATE INDEX "wishes_tenant_id_owner_id_idx" ON "wishes" USING btree ("tenant_id","owner_id");--> statement-breakpoint
CREATE UNIQUE INDEX "wishes_photo_id_idx" ON "wishes" USING btree ("photo_id");