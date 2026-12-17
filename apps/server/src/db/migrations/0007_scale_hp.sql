-- One-time 75x HP scale for existing live characters, creatures, and active world bosses
UPDATE "character_stats" SET "hp" = "hp" * 75 WHERE "hp" > 0 AND "hp" < 1000;
--> statement-breakpoint
UPDATE "creature_instances" SET "hp" = "hp" * 75 WHERE "hp" > 0 AND "hp" < 1000;
--> statement-breakpoint
UPDATE "world_bosses" SET "hp" = "hp" * 75, "max_hp" = "max_hp" * 75 WHERE "max_hp" < 100000;
