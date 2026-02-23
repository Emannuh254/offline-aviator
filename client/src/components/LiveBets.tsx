import React from "react";
import { type PlayerBet, type GameState } from "@/hooks/use-game";
import { formatMoney } from "@/lib/utils";

interface LiveBetsProps {
  bets: PlayerBet[];
  gameState: GameState;
}

export function LiveBets({ bets, gameState }: LiveBetsProps) {
  // Sort: Won first (highest multi), then active (highest amount), then lost
  const sortedBets = [...bets].sort((a, b) => {
    if (a.bet.status === 'won' && b.bet.status !== 'won') return -1;
    if (b.bet.status === 'won' && a.bet.status !== 'won') return 1;
    if (a.bet.status === 'won' && b.bet.status === 'won') {
      return (b.bet.cashoutMultiplier || 0) - (a.bet.cashoutMultiplier || 0);
    }
    return b.bet.amount - a.bet.amount;
  });

  const totalBets = bets.length;
  const totalAmount = bets.reduce((acc, curr) => acc + curr.bet.amount, 0);

  return (
    <div className="bg-card/50 backdrop-blur-sm rounded-2xl border border-border/50 flex flex-col h-[400px] md:h-full overflow-hidden">
      
      {/* Header */}
      <div className="p-4 border-b border-border/50 bg-background/50 flex justify-between items-center">
        <h3 className="font-bold text-foreground flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
          All Bets
        </h3>
        <div className="text-sm font-mono text-muted-foreground">
          {totalBets} bets | {formatMoney(totalAmount)}
        </div>
      </div>

      {/* List Header */}
      <div className="grid grid-cols-3 gap-2 px-4 py-2 text-xs font-bold text-muted-foreground uppercase tracking-wider bg-background/30">
        <div>User</div>
        <div className="text-right">Bet / Multi</div>
        <div className="text-right">Payout</div>
      </div>

      {/* Bets List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
        {sortedBets.map((pb) => {
          const isWon = pb.bet.status === 'won';
          const isLost = pb.bet.status === 'lost';
          const isActive = pb.bet.status === 'active';
          
          let rowClass = "bg-background/20 hover:bg-background/40";
          let multiplierDisplay = "-";
          let payoutDisplay = "-";
          
          if (isWon) {
            rowClass = "bg-success/10 border border-success/30 text-success";
            multiplierDisplay = `${pb.bet.cashoutMultiplier?.toFixed(2)}x`;
            payoutDisplay = formatMoney(pb.bet.winAmount || 0);
          } else if (isLost) {
            rowClass = "opacity-50 grayscale";
            payoutDisplay = formatMoney(0);
          } else if (isActive && gameState.status === 'active') {
            // Predict potential payout
            payoutDisplay = formatMoney(pb.bet.amount * gameState.multiplier);
            multiplierDisplay = "flight";
          }

          return (
            <div key={pb.bet.id} className={`grid grid-cols-3 gap-2 px-3 py-2 rounded-lg text-sm items-center transition-colors ${rowClass}`}>
              <div className="truncate font-medium flex items-center gap-2">
                <div className="w-5 h-5 rounded bg-secondary flex items-center justify-center text-[10px] text-muted-foreground uppercase">
                  {pb.user.username.slice(0, 2)}
                </div>
                {pb.user.username}
              </div>
              <div className="text-right font-mono flex flex-col">
                <span className="text-foreground">{formatMoney(pb.bet.amount)}</span>
                {multiplierDisplay !== "-" && (
                  <span className={`text-xs ${isWon ? 'text-success' : 'text-primary'}`}>
                    {multiplierDisplay}
                  </span>
                )}
              </div>
              <div className={`text-right font-mono font-bold ${isWon ? 'text-success text-glow-success' : ''}`}>
                {payoutDisplay}
              </div>
            </div>
          );
        })}
        {sortedBets.length === 0 && (
          <div className="h-full flex items-center justify-center text-muted-foreground text-sm italic">
            No bets placed yet
          </div>
        )}
      </div>
    </div>
  );
}
