ALTER TABLE items ADD COLUMN duration_minutes INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE items ADD COLUMN reservation_status TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE items ADD COLUMN reservation_url TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE items ADD COLUMN completed INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE routes ADD COLUMN manual_minutes INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE routes ADD COLUMN manual_notes TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE routes ADD COLUMN provider TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS route_usage (user_id TEXT NOT NULL, time_bucket INTEGER NOT NULL, requests INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id,time_bucket));
