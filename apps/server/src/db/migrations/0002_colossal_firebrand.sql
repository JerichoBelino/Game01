CREATE TABLE "guild_raid_hits" (
	"guild_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"character_id" uuid NOT NULL,
	"damage" integer DEFAULT 0 NOT NULL,
	"fights" integer DEFAULT 0 NOT NULL,
	"day" integer DEFAULT 0 NOT NULL,
	"day_fights" integer DEFAULT 0 NOT NULL,
	"claimed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guild_raid_hits_guild_id_week_character_id_pk" PRIMARY KEY("guild_id","week","character_id")
);
--> statement-breakpoint
CREATE TABLE "guild_raids" (
	"guild_id" uuid NOT NULL,
	"week" integer NOT NULL,
	"raid_id" text NOT NULL,
	"hp" jsonb NOT NULL,
	"max_hp" jsonb NOT NULL,
	"defeated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guild_raids_guild_id_week_pk" PRIMARY KEY("guild_id","week")
);
--> statement-breakpoint
ALTER TABLE "guild_raid_hits" ADD CONSTRAINT "guild_raid_hits_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_raid_hits" ADD CONSTRAINT "guild_raid_hits_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guild_raids" ADD CONSTRAINT "guild_raids_guild_id_guilds_id_fk" FOREIGN KEY ("guild_id") REFERENCES "public"."guilds"("id") ON DELETE cascade ON UPDATE no action;