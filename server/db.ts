import "dotenv/config";
import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set");
}

// Resolve absolute path
const dbPath = path.resolve(process.env.DATABASE_URL);
const dbDir = path.dirname(dbPath);

// ✅ Auto-create .db folder if missing
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

// ✅ Create SQLite database (file auto-created if missing)
const sqlite = new Database(dbPath);

// Optional: improve performance
sqlite.pragma("journal_mode = WAL");

export const db = drizzle(sqlite, { schema });
