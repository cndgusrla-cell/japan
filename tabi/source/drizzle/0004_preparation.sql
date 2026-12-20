ALTER TABLE tasks ADD COLUMN category TEXT NOT NULL DEFAULT '직접 추가';
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN detail TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
CREATE TABLE prep_settings (trip_id TEXT PRIMARY KEY REFERENCES trips(id) ON DELETE CASCADE, initialized_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE reservations (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, item_id TEXT REFERENCES items(id) ON DELETE SET NULL, title TEXT NOT NULL, category TEXT NOT NULL, visit_date TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','booked','not_needed')), url TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX reservations_trip ON reservations(trip_id,visit_date);
--> statement-breakpoint
CREATE TABLE reservation_files (id TEXT PRIMARY KEY, reservation_id TEXT NOT NULL REFERENCES reservations(id) ON DELETE CASCADE, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, qr_url TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX reservation_files_trip ON reservation_files(trip_id,reservation_id);
