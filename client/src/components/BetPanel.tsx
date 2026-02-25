import React, { useState } from "react";
import { type GameState, type PlayerBet } from "@/hooks/use-game";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatMoney } from "@/lib/utils";
import confetti from "canvas-confetti";

interface BetPanelProps {
  gameState: GameState;
  myBet?: PlayerBet;
  onPlaceBet: (amount: number, autoCashout?: number) => Promise<any>;
  onCashout: () => Promise<any>;
  isPlacing: boolean;
  isCashingOut: boolean;
  balance: number;
}

export function BetPanel({ 
  gameState, 
  myBet, 
  onPlaceBet, 
  onCashout, 
  isPlacing, 
  isCashingOut,
  balance
}: BetPanelProps) {
  const [amountStr, setAmountStr] = useState("10.00");
  const [autoCashoutStr, setAutoCashoutStr] = useState("2.00");
  const [useAuto, setUseAuto] = useState(false);

  const handlePlaceBet = () => {
    const amount = Math.floor(parseFloat(amountStr) * 100);
    const autoCashout = useAuto && autoCashoutStr ? parseFloat(autoCashoutStr) : undefined;
    
    if (isNaN(amount) || amount <= 0) return;
    if (amount > balance) return;

    onPlaceBet(amount, autoCashout);
  };

  const handleCashout = async () => {
    try {
      await onCashout();
      // Fire confetti on manual successful cashout
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ['#00ff66', '#ffffff']
      });
    } catch (e) {
      // Error handled by hook
    }
  };

  const isBettingPhase = gameState.status === 'betting';
  const isActive = gameState.status === 'active';
  
  // Derived state for button
  const hasActiveBet = myBet?.bet.status === 'active';
  const hasWonBet = myBet?.bet.status === 'won';
  
  const canBet = (isBettingPhase || isActive || gameState.status === 'crashed') && !myBet;
  const canCashout = isActive && hasActiveBet;

  const currentWin = hasActiveBet ? (myBet.bet.amount * gameState.multiplier) : 0;

  return (
    <div className="bg-card rounded-2xl p-4 md:p-6 border border-border shadow-xl w-full max-w-sm mx-auto flex flex-col gap-6">
      
      {/* Inputs Section */}
      <div className="flex gap-4">
        <div className="flex-1 space-y-2">
          <Label htmlFor="amount" className="text-muted-foreground text-xs font-bold uppercase tracking-wider">Bet Amount</Label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono">$</span>
            <Input 
              id="amount"
              type="number" 
              value={amountStr}
              onChange={(e) => setAmountStr(e.target.value)}
              disabled={!canBet || isPlacing}
              className="pl-7 bg-background border-border font-mono text-lg"
              step="1.00"
            />
          </div>
          <div className="flex gap-2 mt-2">
            {[10, 50, 100].map(val => (
              <button 
                key={val}
                onClick={() => setAmountStr(val.toFixed(2))}
                disabled={!canBet || isPlacing}
                className="flex-1 text-xs py-1 rounded bg-secondary text-secondary-foreground hover:bg-secondary/80 disabled:opacity-50 transition-colors"
              >
                +${val}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <div className="flex items-center justify-between">
             <Label htmlFor="auto" className="text-muted-foreground text-xs font-bold uppercase tracking-wider">Auto Cashout</Label>
             <input 
               type="checkbox" 
               checked={useAuto} 
               onChange={(e) => setUseAuto(e.target.checked)}
               disabled={!canBet || isPlacing}
               className="accent-primary"
             />
          </div>
          <div className="relative">
            <Input 
              id="auto"
              type="number" 
              value={autoCashoutStr}
              onChange={(e) => setAutoCashoutStr(e.target.value)}
              disabled={!canBet || !useAuto || isPlacing}
              className="pr-7 bg-background border-border font-mono text-lg"
              step="0.1"
            />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground font-mono">x</span>
          </div>
        </div>
      </div>

      {/* Action Button */}
      <div className="h-20">
        {canBet ? (
          <Button 
            onClick={handlePlaceBet} 
            disabled={isPlacing || (parseFloat(amountStr) * 100 > balance)}
            className="w-full h-full text-2xl font-black tracking-widest uppercase rounded-xl transition-all hover:-translate-y-1 box-glow bg-primary hover:bg-primary/90 text-primary-foreground"
          >
            {isPlacing ? "Placing..." : (isActive ? "Bet Next" : "Bet")}
          </Button>
        ) : canCashout ? (
          <Button 
            onClick={handleCashout}
            disabled={isCashingOut}
            className="w-full h-full text-2xl font-black tracking-widest uppercase rounded-xl transition-all hover:-translate-y-1 box-glow-success bg-success hover:bg-success/90 text-success-foreground flex flex-col items-center justify-center gap-1 leading-none"
          >
            <span>Cash Out</span>
            <span className="text-lg font-mono">{formatMoney(currentWin)}</span>
          </Button>
        ) : hasWonBet ? (
          <div className="w-full h-full bg-success/20 border-2 border-success text-success rounded-xl flex flex-col items-center justify-center font-bold">
            <span className="text-sm uppercase tracking-widest">You Won!</span>
            <span className="text-2xl font-mono">{formatMoney(myBet.bet.winAmount || 0)}</span>
          </div>
        ) : myBet?.bet.status === 'lost' ? (
          <div className="w-full h-full bg-destructive/10 border-2 border-destructive/50 text-destructive rounded-xl flex items-center justify-center font-bold text-xl uppercase tracking-widest">
            Crashed
          </div>
        ) : (
          <Button 
            disabled 
            className="w-full h-full text-xl font-bold uppercase rounded-xl bg-secondary text-muted-foreground opacity-50"
          >
            Waiting for next round
          </Button>
        )}
      </div>
    </div>
  );
}
