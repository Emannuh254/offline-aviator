import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

/* ================= USERS ================= */

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),

  username: text("username").notNull().unique(),
  password: text("password").notNull(),

  balance: integer("balance").notNull().default(0),

  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),

  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

/* ================= ROUNDS ================= */

export const rounds = sqliteTable("rounds", {
  id: integer("id").primaryKey({ autoIncrement: true }),

  crashPoint: real("crash_point").notNull(),

  serverSeed: text("server_seed").notNull(),
  clientSeed: text("client_seed").notNull(),
  nonce: integer("nonce").notNull(),

  status: text("status", {
    enum: ["pending", "betting", "active", "crashed"],
  })
    .notNull()
    .default("pending"),

  startTime: integer("start_time", { mode: "timestamp" }),
  endTime: integer("end_time", { mode: "timestamp" }),
});

/* ================= BETS ================= */

export const bets = sqliteTable("bets", {
  id: integer("id").primaryKey({ autoIncrement: true }),

  userId: integer("user_id").notNull(),
  roundId: integer("round_id").notNull(),

  amount: integer("amount").notNull(),

  cashoutMultiplier: real("cashout_multiplier"),
  autoCashout: real("auto_cashout"),

  winAmount: integer("win_amount"),

  status: text("status", {
    enum: ["active", "won", "lost"],
  })
    .notNull()
    .default("active"),

  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(
    () => new Date(),
  ),
});

/* ================= ZOD ================= */

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertBetSchema = createInsertSchema(bets).pick({
  amount: true,
  autoCashout: true,
});

/* ================= TYPES ================= */

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Round = typeof rounds.$inferSelect;
export type Bet = typeof bets.$inferSelect;
export type InsertBet = z.infer<typeof insertBetSchema>;
