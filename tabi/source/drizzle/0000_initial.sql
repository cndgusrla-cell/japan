CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', created_at TEXT DEFAULT CURRENT_TIMESTAMP);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS login_limits (ip TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_start INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, name TEXT NOT NULL, city TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, description TEXT DEFAULT '', updated_at INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS members (trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, PRIMARY KEY(trip_id,user_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS items (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, day INTEGER NOT NULL, time TEXT NOT NULL, title TEXT NOT NULL, category TEXT NOT NULL, notes TEXT DEFAULT '', address TEXT DEFAULT '', place_id TEXT DEFAULT '', lat REAL, lng REAL, photo TEXT DEFAULT '', cost INTEGER NOT NULL DEFAULT 0, position INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS routes (trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, from_id TEXT NOT NULL, to_id TEXT NOT NULL, mode TEXT NOT NULL, alt INTEGER NOT NULL DEFAULT 0, departure TEXT DEFAULT '', updated_at INTEGER NOT NULL, PRIMARY KEY(trip_id,from_id,to_id));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tasks (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, title TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, updated_by TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS expenses (id TEXT PRIMARY KEY, trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE, title TEXT NOT NULL, amount INTEGER NOT NULL, payer TEXT NOT NULL, date TEXT NOT NULL, updated_at INTEGER NOT NULL);
