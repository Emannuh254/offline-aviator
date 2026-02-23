import { useState, useEffect, useRef, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, wsEvents } from "@shared/routes";
import { type Bet, type Round, type InsertBet } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "./use-auth";

export type GameStatus = 'betting' | 'active' | 'crashed';

export interface GameState {
  status: GameStatus;
  multiplier: number;
  roundId?: number;
  elapsed: number;
  crashPoint?: number;
}

export interface PlayerBet {
  bet: Bet;
  user: { id: number; username: string };
}

export function useGame() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  
  const [gameState, setGameState] = useState<GameState>({
    status: 'betting',
    multiplier: 1.00,
    elapsed: 0,
  });
  
  const [activeBets, setActiveBets] = useState<PlayerBet[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  // Fetch initial state
  useQuery({
    queryKey: ['gameState'],
    queryFn: async () => {
      const res = await fetch(api.game.state.path);
      if (!res.ok) return null;
      const data = api.game.state.responses[200].parse(await res.json());
      setGameState(prev => ({ ...prev, ...data }));
      return data;
    },
    refetchOnWindowFocus: false,
  });

  // Fetch current bets
  useQuery({
    queryKey: ['currentBets'],
    queryFn: async () => {
      const res = await fetch(api.bets.current.path);
      if (!res.ok) return [];
      const data = api.bets.current.responses[200].parse(await res.json());
      setActiveBets(data);
      return data;
    },
    refetchOnWindowFocus: false,
  });

  // Fetch History
  const { data: history = [] } = useQuery({
    queryKey: ['gameHistory'],
    queryFn: async () => {
      const res = await fetch(api.game.history.path);
      if (!res.ok) return [];
      return api.game.history.responses[200].parse(await res.json());
    },
    refetchInterval: false,
  });

  // WebSocket Connection
  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    let reconnectTimeout: ReturnType<typeof setTimeout>;
    
    const connect = () => {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const { type, payload } = JSON.parse(event.data);
          
          switch (type) {
            case wsEvents.SERVER_STATE_UPDATE:
              setGameState(prev => ({
                ...prev,
                status: payload.status,
                multiplier: payload.multiplier,
                elapsed: payload.elapsed,
                roundId: payload.roundId
              }));
              break;
              
            case wsEvents.SERVER_ROUND_START:
              setGameState({
                status: 'active',
                multiplier: 1.00,
                elapsed: 0,
                roundId: payload.roundId
              });
              // Clear previous crashed bets if any, but keep betting phase ones
              break;
              
            case wsEvents.SERVER_ROUND_CRASH:
              setGameState(prev => ({
                ...prev,
                status: 'crashed',
                crashPoint: payload.crashPoint,
                multiplier: payload.crashPoint
              }));
              queryClient.invalidateQueries({ queryKey: ['gameHistory'] });
              
              // Mark all remaining active bets as lost
              setActiveBets(prev => prev.map(pb => 
                pb.bet.status === 'active' ? { ...pb, bet: { ...pb.bet, status: 'lost' } } : pb
              ));
              break;
              
            case wsEvents.SERVER_BET_PLACED:
              setActiveBets(prev => {
                const exists = prev.find(b => b.bet.id === payload.bet.id);
                if (exists) return prev;
                return [...prev, payload].sort((a, b) => b.bet.amount - a.bet.amount);
              });
              if (user && payload.user.id === user.id) {
                queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
              }
              break;
              
            case wsEvents.SERVER_BET_CASHED_OUT:
              setActiveBets(prev => prev.map(pb => 
                pb.bet.id === payload.bet.id ? payload : pb
              ));
              if (user && payload.user.id === user.id) {
                queryClient.invalidateQueries({ queryKey: [api.auth.me.path] });
              }
              break;
              
            case wsEvents.SERVER_BALANCE_UPDATE:
              if (user && payload.userId === user.id) {
                queryClient.setQueryData([api.auth.me.path], (old: User | undefined) => 
                  old ? { ...old, balance: payload.balance } : old
                );
              }
              break;
          }
        } catch (err) {
          console.error("Failed to parse WS message", err);
        }
      };

      ws.onclose = () => {
        // Attempt reconnect
        reconnectTimeout = setTimeout(connect, 3000);
      };
    };

    connect();

    return () => {
      clearTimeout(reconnectTimeout);
      if (wsRef.current) wsRef.current.close();
    };
  }, [queryClient, user]);

  // Mutations
  const placeBetMutation = useMutation({
    mutationFn: async (data: InsertBet) => {
      const res = await fetch(api.bets.place.path, {
        method: api.bets.place.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include"
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to place bet");
      }
      return api.bets.place.responses[201].parse(await res.json());
    },
    onError: (err: Error) => {
      toast({ title: "Bet Failed", description: err.message, variant: "destructive" });
    }
  });

  const cashoutMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(api.bets.cashout.path, {
        method: api.bets.cashout.method,
        credentials: "include"
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to cashout");
      }
      return api.bets.cashout.responses[200].parse(await res.json());
    },
    onSuccess: (data) => {
      // Optimistic update handled via WS mostly, but UI can react here too
    },
    onError: (err: Error) => {
      toast({ title: "Cashout Failed", description: err.message, variant: "destructive" });
    }
  });

  // Helper to find my active bet
  const myBet = user ? activeBets.find(pb => pb.user.id === user.id && pb.bet.roundId === gameState.roundId) : undefined;
  
  // Clear bets strictly when transitioning from crashed to betting
  useEffect(() => {
    if (gameState.status === 'betting') {
      // Only keep bets that belong to the UPCOMING round if we know it, otherwise clear.
      // Usually, when status goes to betting, a new round is forming. 
      // Server will broadcast new bets for it.
      setActiveBets(prev => prev.filter(pb => pb.bet.status === 'active' && pb.bet.roundId === gameState.roundId));
    }
  }, [gameState.status, gameState.roundId]);

  return {
    gameState,
    activeBets,
    history,
    myBet,
    placeBet: placeBetMutation.mutateAsync,
    isPlacingBet: placeBetMutation.isPending,
    cashout: cashoutMutation.mutateAsync,
    isCashingOut: cashoutMutation.isPending
  };
}
