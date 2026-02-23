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

      // Check if already bet
      const existingBets = await storage.getActiveBets(state.roundId!);
      if (existingBets.some(b => b.userId === user.id)) {
        return res.status(400).json({ message: "Already placed a bet" });
      }

      // Deduct balance
      const newBalance = user.balance - input.amount;
      await storage.updateUserBalance(user.id, newBalance);
      gameEngine.sendToUser(user.id, wsEvents.SERVER_BALANCE_UPDATE, { balance: newBalance });

      const bet = await storage.createBet({
        ...input,
        userId: user.id,
        roundId: state.roundId!
      });

      gameEngine.broadcast(wsEvents.SERVER_BET_PLACED, { bet, user });
      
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

  return httpServer;
}