import type { Express } from "express";
import { Server } from "http";
import { storage } from "./storage";
import { setupAuth } from "./auth";
import { GameEngine } from "./game";
import { api, errorSchemas, wsEvents } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupAuth(app);

  const gameEngine = new GameEngine(httpServer);

  app.get(api.game.state.path, (req, res) => {
    res.json(gameEngine.getStatus());
  });

  app.get(api.game.history.path, async (req, res) => {
    const rounds = await storage.getRecentRounds(20);
    res.json(rounds);
  });

  app.get(api.bets.current.path, async (req, res) => {
    const state = gameEngine.getStatus();
    if (!state.roundId) return res.json([]);
    const bets = await storage.getActiveBets(state.roundId);
    res.json(bets.map(b => ({ bet: b, user: b.user })));
  });

  app.post(api.bets.place.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    const state = gameEngine.getStatus();
    if (state.status !== 'betting') {
      return res.status(400).json({ message: "Betting is closed" });
    }

    try {
      const input = api.bets.place.input.parse(req.body);
      
      const user = await storage.getUser(req.user.id);
      if (!user || user.balance < input.amount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }

      const state = gameEngine.getStatus();
      const targetRoundId = state.status === 'betting' ? state.roundId : (state.roundId ? state.roundId + 1 : null);

      if (!targetRoundId) {
        return res.status(400).json({ message: "No active round to bet on" });
      }

      // Check if already bet on this specific round
      const existingBets = await storage.getActiveBets(targetRoundId);
      if (existingBets.some(b => b.userId === user.id)) {
        return res.status(400).json({ message: "Already placed a bet for this round" });
      }

      // Deduct balance
      const newBalance = user.balance - input.amount;
      await storage.updateUserBalance(user.id, newBalance);
      gameEngine.sendToUser(user.id, wsEvents.SERVER_BALANCE_UPDATE, { balance: newBalance });

      const bet = await storage.createBet({
        ...input,
        userId: user.id,
        roundId: targetRoundId
      });

      if (targetRoundId === state.roundId) {
        gameEngine.broadcast(wsEvents.SERVER_BET_PLACED, { bet, user });
      }
      
      res.status(201).json(bet);
    } catch (e) {
      if (e instanceof z.ZodError) {
        res.status(400).json({ message: e.errors[0].message });
      } else {
        res.status(500).json({ message: "Internal server error" });
      }
    }
  });

  app.post(api.bets.cashout.path, async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);

    try {
      const winAmount = await gameEngine.handleCashout(req.user.id);
      res.json({ message: "Cashed out successfully", winAmount });
    } catch (e: any) {
      res.status(400).json({ message: e.message || "Failed to cash out" });
    }
  });

  // Admin Routes
  app.get("/api/admin/users", async (req, res) => {
    if (!req.isAuthenticated() || !req.user.isAdmin) return res.sendStatus(403);
    const users = await storage.getAllUsers();
    res.json(users.map(({ password, ...u }) => u));
  });

  app.post("/api/admin/grant-coins", async (req, res) => {
    if (!req.isAuthenticated() || !req.user.isAdmin) return res.sendStatus(403);
    const { userId, amount } = req.body;
    if (typeof amount !== 'number' || amount <= 0) return res.status(400).json({ message: "Invalid amount" });
    
    const user = await storage.getUser(userId);
    if (!user) return res.status(404).json({ message: "User not found" });

    const newBalance = user.balance + amount;
    await storage.updateUserBalance(userId, newBalance);
    gameEngine.sendToUser(userId, wsEvents.SERVER_BALANCE_UPDATE, { balance: newBalance });
    
    res.json({ success: true, balance: newBalance });
  });

  return httpServer;
}