import { pgTable, text, serial, integer, doublePrecision, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  balance: integer("balance").notNull().default(0), // Changed from 100000 to 0
  isAdmin: boolean("is_admin").notNull().default(false), // Added isAdmin flag
  createdAt: timestamp("created_at").defaultNow(),
});

export const rounds = pgTable("rounds", {
  id: serial("id").primaryKey(),
  crashPoint: doublePrecision("crash_point").notNull(),
  serverSeed: text("server_seed").notNull(),
  clientSeed: text("client_seed").notNull(),
  nonce: integer("nonce").notNull(),
  status: text("status", { enum: ['pending', 'betting', 'active', 'crashed'] }).notNull().default('pending'),
  startTime: timestamp("start_time"),
  endTime: timestamp("end_time"),
});

export const bets = pgTable("bets", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  roundId: integer("round_id").notNull(),
  amount: integer("amount").notNull(), // in cents
  cashoutMultiplier: doublePrecision("cashout_multiplier"),
  autoCashout: doublePrecision("auto_cashout"),
  winAmount: integer("win_amount"), // in cents
  status: text("status", { enum: ['active', 'won', 'lost'] }).notNull().default('active'),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertBetSchema = createInsertSchema(bets).pick({
  amount: true,
  autoCashout: true,
});

export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Round = typeof rounds.$inferSelect;
export type Bet = typeof bets.$inferSelect;
export type InsertBet = z.infer<typeof insertBetSchema>;
