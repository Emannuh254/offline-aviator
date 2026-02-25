import {
  users,
  rounds,
  bets,
  type User,
  type InsertUser,
  type Bet,
  type InsertBet,
  type Round,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserBalance(id: number, balance: number): Promise<User>;
  getAllUsers(): Promise<User[]>;
  createAdminIfNotExists(passwordHash: string): Promise<void>;

  createRound(
    crashPoint: number,
    serverSeed: string,
    clientSeed: string,
    nonce: number,
  ): Promise<Round>;
  updateRoundStatus(id: number, status: string, endTime?: Date): Promise<Round>;
  getRecentRounds(limit?: number): Promise<Round[]>;

  createBet(bet: InsertBet & { userId: number; roundId: number }): Promise<Bet>;
  updateBetStatus(
    id: number,
    status: string,
    cashoutMultiplier?: number,
    winAmount?: number,
  ): Promise<Bet>;
  getActiveBets(
    roundId: number,
  ): Promise<(Bet & { user: Omit<User, "password"> })[]>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async updateUserBalance(id: number, balance: number): Promise<User> {
    const [user] = await db
      .update(users)
      .set({ balance })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return await db.select().from(users);
  }

  async createAdminIfNotExists(passwordHash: string): Promise<void> {
    const [existingAdmin] = await db
      .select()
      .from(users)
      .where(eq(users.username, "admin"));
    if (!existingAdmin) {
      await db.insert(users).values({
        username: "admin",
        password: passwordHash,
        balance: 0,
        isAdmin: true,
      });
    }
  }

  async createRound(
    crashPoint: number,
    serverSeed: string,
    clientSeed: string,
    nonce: number,
  ): Promise<Round> {
    const [round] = await db
      .insert(rounds)
      .values({
        crashPoint,
        serverSeed,
        clientSeed,
        nonce,
        status: "pending",
      })
      .returning();
    return round;
  }

  async updateRoundStatus(
    id: number,
    status: string,
    endTime?: Date,
  ): Promise<Round> {
    const [round] = await db
      .update(rounds)
      .set({ status, endTime })
      .where(eq(rounds.id, id))
      .returning();
    return round;
  }

  async getRecentRounds(limit = 20): Promise<Round[]> {
    return await db
      .select()
      .from(rounds)
      .where(eq(rounds.status, "crashed"))
      .orderBy(desc(rounds.id))
      .limit(limit);
  }

  async createBet(
    bet: InsertBet & { userId: number; roundId: number },
  ): Promise<Bet> {
    const [newBet] = await db.insert(bets).values(bet).returning();
    return newBet;
  }

  async updateBetStatus(
    id: number,
    status: string,
    cashoutMultiplier?: number,
    winAmount?: number,
  ): Promise<Bet> {
    const [bet] = await db
      .update(bets)
      .set({ status, cashoutMultiplier, winAmount })
      .where(eq(bets.id, id))
      .returning();
    return bet;
  }

  async getActiveBets(
    roundId: number,
  ): Promise<(Bet & { user: Omit<User, "password"> })[]> {
    const activeBets = await db
      .select({
        bet: bets,
        user: users,
      })
      .from(bets)
      .innerJoin(users, eq(bets.userId, users.id))
      .where(eq(bets.roundId, roundId));

    return activeBets.map((r) => {
      const { password, ...userWithoutPassword } = r.user;
      return { ...r.bet, user: userWithoutPassword };
    });
  }
}

export const storage = new DatabaseStorage();
