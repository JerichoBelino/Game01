CREATE TABLE "character_bank" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"character_id" uuid NOT NULL,
	"item_id" text NOT NULL,
	"qty" integer NOT NULL,
	"enhance" integer DEFAULT 0 NOT NULL,
	"rolls" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bank_qty_pos" CHECK ("character_bank"."qty" > 0)
);
--> statement-breakpoint
ALTER TABLE "character_bank" ADD CONSTRAINT "character_bank_character_id_characters_id_fk" FOREIGN KEY ("character_id") REFERENCES "public"."characters"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "character_bank" ADD CONSTRAINT "character_bank_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "character_bank_char_idx" ON "character_bank" USING btree ("character_id");