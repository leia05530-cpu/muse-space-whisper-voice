DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE settings (
  id INTEGER PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  topics TEXT NOT NULL DEFAULT '[]',
  rate REAL NOT NULL DEFAULT 0.9,
  pitch REAL NOT NULL DEFAULT 0.9,
  volume REAL NOT NULL DEFAULT 0.8,
  daily_time TEXT NOT NULL DEFAULT '21:30',
  dark_min INTEGER NOT NULL DEFAULT 3,
  dark_max INTEGER NOT NULL DEFAULT 8,
  auto_dark INTEGER NOT NULL DEFAULT 1,
  onboarded INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE favorites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  text TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'text',
  is_example INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
