import { WebSocket, WebSocketServer } from 'ws';
import { Server } from 'http';
import { storage } from './storage';
import { wsEvents } from '@shared/routes';
import crypto from 'crypto';

interface Client extends WebSocket {
  userId?: number;
  username?: string;
  isAlive: boolean;
}

export class GameEngine {
  private wss: WebSocketServer;
  private status: 'betting' | 'active' | 'crashed' = 'crashed';
  private currentRoundId: number | null = null;
  private crashPoint: number = 1.0;
  private multiplier: number = 1.0;
  private startTime: number = 0;
  
  private growthRate = 0.06;
  private gameLoop: NodeJS.Timeout | null = null;
  private stateBroadcastInterval: NodeJS.Timeout | null = null;

  private serverSeed: string = '';
  private clientSeed: string = '00000000000000000000000000000000'; // Default daily hash
  private nonce: number = 0;

  constructor(server: Server) {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.setupWebSocket();
    this.startNewRound();
  }

  private setupWebSocket() {
    this.wss.on('connection', (ws: Client) => {
      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });
      
      ws.on('message', (message: string) => {
        try {
          const data = JSON.parse(message.toString());
          if (data.type === 'auth' && data.userId) {
            ws.userId = data.userId;
            ws.username = data.username;
          }
        } catch (e) {}
      });

      // Send initial state
      ws.send(JSON.stringify({
        type: wsEvents.SERVER_STATE_UPDATE,
        payload: {
          status: this.status,
          multiplier: this.multiplier,
          roundId: this.currentRoundId,
          elapsed: this.status === 'active' ? Date.now() - this.startTime : 0
        }
      }));
    });

    const interval = setInterval(() => {
      this.wss.clients.forEach((ws: WebSocket) => {
        const client = ws as Client;
        if (!client.isAlive) return client.terminate();
        client.isAlive = false;
        client.ping();
      });
    }, 30000);

    this.wss.on('close', () => clearInterval(interval));
  }

  public broadcast(type: string, payload: any) {
    const msg = JSON.stringify({ type, payload });
    this.wss.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  }

  public sendToUser(userId: number, type: string, payload: any) {
    const msg = JSON.stringify({ type, payload });
    this.wss.clients.forEach(client => {
      const c = client as Client;
      if (c.readyState === WebSocket.OPEN && c.userId === userId) {
        c.send(msg);
      }
    });
  }

  private generateCrashPoint() {
    this.serverSeed = crypto.randomBytes(32).toString('hex');
    this.nonce++;
    
    const hmac = crypto.createHmac('sha256', this.serverSeed);
    hmac.update(`${this.clientSeed}:${this.nonce}`);
    const hash = hmac.digest('hex');
    
    const h = parseInt(hash.slice(0, 13), 16);
    const e = Math.pow(2, 52);
    const result = h / e;
    
    const crash = Math.max(1.00, Math.floor(100 / (1 - result)) / 100);
    return crash;
  }

  private async startNewRound() {
    this.status = 'betting';
    this.multiplier = 1.0;
    this.crashPoint = this.generateCrashPoint();
    
    const round = await storage.createRound(this.crashPoint, this.serverSeed, this.clientSeed, this.nonce);
    this.currentRoundId = round.id;

    this.broadcast(wsEvents.SERVER_ROUND_START, { roundId: this.currentRoundId });
    this.broadcastState();

    // Betting phase: 5 seconds
    setTimeout(() => this.startGame(), 5000);
  }

  private async startGame() {
    this.status = 'active';
    this.startTime = Date.now();
    await storage.updateRoundStatus(this.currentRoundId!, 'active');
    
    this.gameLoop = setInterval(() => this.tick(), 50); // 20 fps server tick
    this.stateBroadcastInterval = setInterval(() => this.broadcastState(), 100); // 10 fps state sync
  }

  private async tick() {
    if (this.status !== 'active') return;

    const elapsed = Date.now() - this.startTime;
    this.multiplier = Math.pow(Math.E, this.growthRate * (elapsed / 1000));

    if (this.multiplier >= this.crashPoint) {
      this.multiplier = this.crashPoint;
      await this.crash();
      return;
    }

    // Process auto-cashouts
    const activeBets = await storage.getActiveBets(this.currentRoundId!);
    for (const bet of activeBets) {
      if (bet.status === 'active' && bet.autoCashout && this.multiplier >= bet.autoCashout) {
        await this.handleCashout(bet.userId, bet.autoCashout);
      }
    }
  }

  private async crash() {
    this.status = 'crashed';
    if (this.gameLoop) clearInterval(this.gameLoop);
    if (this.stateBroadcastInterval) clearInterval(this.stateBroadcastInterval);
    
    await storage.updateRoundStatus(this.currentRoundId!, 'crashed', new Date());
    
    // Process lost bets
    const activeBets = await storage.getActiveBets(this.currentRoundId!);
    for (const bet of activeBets) {
      if (bet.status === 'active') {
        await storage.updateBetStatus(bet.id, 'lost');
      }
    }

    this.broadcast(wsEvents.SERVER_ROUND_CRASH, { crashPoint: this.crashPoint });
    this.broadcastState();

    // 3 seconds between rounds
    setTimeout(() => this.startNewRound(), 3000);
  }

  private broadcastState() {
    this.broadcast(wsEvents.SERVER_STATE_UPDATE, {
      status: this.status,
      multiplier: this.multiplier,
      roundId: this.currentRoundId,
      elapsed: this.status === 'active' ? Date.now() - this.startTime : 0
    });
  }

  public getStatus() {
    return {
      status: this.status,
      multiplier: this.multiplier,
      roundId: this.currentRoundId,
      elapsed: this.status === 'active' ? Date.now() - this.startTime : 0
    };
  }

  public async handleCashout(userId: number, cashoutValue?: number) {
    if (this.status !== 'active') throw new Error("Round is not active");
    
    const activeBets = await storage.getActiveBets(this.currentRoundId!);
    const bet = activeBets.find(b => b.userId === userId && b.status === 'active');
    
    if (!bet) throw new Error("No active bet found");

    const cashoutMul = cashoutValue || this.multiplier;
    if (cashoutMul > this.crashPoint) throw new Error("Crashed already");

    const winAmount = Math.floor(bet.amount * cashoutMul);
    
    await storage.updateBetStatus(bet.id, 'won', cashoutMul, winAmount);
    
    const user = await storage.getUser(userId);
    if (user) {
      const newBalance = user.balance + winAmount;
      await storage.updateUserBalance(userId, newBalance);
      this.sendToUser(userId, wsEvents.SERVER_BALANCE_UPDATE, { balance: newBalance });
    }

    this.broadcast(wsEvents.SERVER_BET_CASHED_OUT, { bet: { ...bet, status: 'won', cashoutMultiplier: cashoutMul, winAmount }, user: bet.user });
    return winAmount;
  }
}