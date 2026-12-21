import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  topics: text("topics").notNull().default("[]"),
  rate: real("rate").notNull().default(0.9),
  pitch: real("pitch").notNull().default(0.9),
  volume: real("volume").notNull().default(0.8),
  dailyTime: text("daily_time").notNull().default("21:30"),
  darkMin: integer("dark_min").notNull().default(3),
  darkMax: integer("dark_max").notNull().default(8),
  autoDark: integer("auto_dark").notNull().default(1),
  onboarded: integer("onboarded").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const favorites = sqliteTable("favorites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  text: text("text").notNull(),
  category: text("category").notNull().default(""),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const history = sqliteTable("history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  source: text("source", { enum: ["text", "voice"] }).notNull().default("text"),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
