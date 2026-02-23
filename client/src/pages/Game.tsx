import React from "react";
import { useAuth } from "@/hooks/use-auth";
import { useGame } from "@/hooks/use-game";
import { useLocation } from "wouter";
import { GameCanvas } from "@/components/GameCanvas";
import { BetPanel } from "@/components/BetPanel";
import { LiveBets } from "@/components/LiveBets";
import { HistoryBar } from "@/components/HistoryBar";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/utils";
import { LogOut, User, Wallet } from "lucide-react";

export default function GamePage() {
  const { user, logout } = useAuth();
  const [, setLocation] = useLocation();
  const { 
    gameState, 
    activeBets, 
    history, 
    myBet, 
    placeBet, 
    cashout, 
    isPlacingBet, 
    isCashingOut 
  } = useGame();

  // Protect route
  if (!user) {
    setLocation("/auth");
    return null;
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Navbar */}
      <header className="h-16 border-b border-border/50 bg-card/50 backdrop-blur-md sticky top-0 z-50 flex items-center justify-between px-4 lg:px-8">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-black tracking-tighter text-primary text-glow">
            CRASH<span className="text-foreground">.BET</span>
          </h1>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-2 bg-background/50 px-4 py-2 rounded-full border border-white/5">
             <User className="w-4 h-4 text-muted-foreground" />
             <span className="font-bold text-sm">{user.username}</span>
          </div>
          
          <div className="flex items-center gap-2 bg-success/10 text-success px-4 py-2 rounded-full border border-success/20 box-glow-success">
             <Wallet className="w-4 h-4" />
             <span className="font-mono font-bold">{formatMoney(user.balance)}</span>
          </div>

          <Button variant="ghost" size="icon" onClick={() => logout()} className="text-muted-foreground hover:text-foreground">
            <LogOut className="w-5 h-5" />
          </Button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 p-4 lg:p-8 max-w-[1600px] mx-auto w-full flex flex-col gap-6">
        
        {/* History Bar */}
        <div className="w-full bg-card/30 p-2 rounded-xl border border-white/5">
          <HistoryBar history={history} />
        </div>

        <div className="flex flex-col lg:flex-row gap-6 h-full min-h-[600px]">
          
          {/* Left Column: Canvas & Controls */}
          <div className="flex-1 flex flex-col gap-6">
            {/* The Game Screen */}
            <div className="w-full">
              <GameCanvas gameState={gameState} />
            </div>

            {/* Bet Controls */}
            <div className="mt-auto">
              <BetPanel 
                gameState={gameState}
                myBet={myBet}
                onPlaceBet={placeBet}
                onCashout={cashout}
                isPlacing={isPlacingBet}
                isCashingOut={isCashingOut}
                balance={user.balance}
              />
            </div>
          </div>

          {/* Right Column: Live Bets Feed */}
          <div className="w-full lg:w-[400px] shrink-0">
            <LiveBets bets={activeBets} gameState={gameState} />
          </div>

        </div>
      </main>
    </div>
  );
}
