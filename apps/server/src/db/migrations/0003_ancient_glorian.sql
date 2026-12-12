CREATE TABLE "ladder" (
	"character_id" uuid PRIMARY KEY NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	"best_rating" integer DEFAULT 1000 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"losses" integer DEFAULT 0 NOT NULL,
	"day" integer DEFAULT 0 NOT NULL,
	"day_fights" integer DEFAULT 0 NOT NULL,
	"power" integer DEFAULT 0 NOT NULL,
	"tower" integer DEFAULT 0 NOT NULL,
	"week" integer DEFAULT 0 NOT NULL,
	"week_best" integer DEFAULT 1000 NOT NULL,
	"prev_best" integer,
	"offers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"history" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_boss_hits" (
	"window" integer NOT NULL,
	"character_id" uuid NOT NULL,
	"damage" integer DEFAULT 0 NOT NULL,
	"fights" integer DEFAULT 0 NOT NULL,
	"claimed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "world_boss_hits_window_character_id_pk" PRIMARY KEY("window","character_id")
);
--> statement-breakpoint
CREATE TABLE "world_bosses" (
	"window" integer PRIMARY KEY NOT NULL,
	"boss_id" text NOT NULL,
	"hp" integer NOT NULL,
	"max_hp" integer NOT NULL,
	"defeated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ladder" ADD CONSTRAINT "ladder_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_boss_hits" ADD CONSTRAINT "world_boss_hits_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ladder_rating_idx" ON "ladder" USING btree ("rating");--> statement-breakpoint
CREATE INDEX "ladder_power_idx" ON "ladder" USING btree ("power");--> statement-breakpoint
CREATE INDEX "ladder_tower_idx" ON "ladder" USING btree ("tower");--> statement-breakpoint
CREATE INDEX "world_boss_hits_dmg_idx" ON "world_boss_hits" USING btree ("window","damage");