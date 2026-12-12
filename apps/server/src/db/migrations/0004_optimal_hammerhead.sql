CREATE TABLE "guild_farm_keepers" (
	"character_id" uuid PRIMARY KEY NOT NULL,
	"guild_id" uuid NOT NULL,
	"given" integer DEFAULT 0 NOT NULL,
	"tend_day" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guild_farm_pens" (
	"instance_id" uuid PRIMARY KEY NOT NULL,
	"guild_id" uuid NOT NULL,
	"character_id" uuid NOT NULL,
	"stored" double precision DEFAULT 0 NOT NULL,
	"earned" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "guild_farms" (
	"guild_id" uuid PRIMARY KEY NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"feed" double precision DEFAULT 48 NOT NULL,
	"last_tick" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "guild_farm_keepers" ADD CONSTRAINT "guild_farm_keepers_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_farm_keepers" ADD CONSTRAINT "guild_farm_keepers_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_farm_pens" ADD CONSTRAINT "guild_farm_pens_instance_id_creature_instances_id_fk" FOREIGN KEY ("instance_id") REFERENCES "public"."creature_instances"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_farm_pens" ADD CONSTRAINT "guild_farm_pens_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_farm_pens" ADD CONSTRAINT "guild_farm_pens_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_farms" ADD CONSTRAINT "guild_farms_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "farm_pen_guild_idx" ON "guild_farm_pens" USING btree ("guild_id");--> statement-breakpoint
CREATE INDEX "farm_pen_owner_idx" ON "guild_farm_pens" USING btree ("character_id");