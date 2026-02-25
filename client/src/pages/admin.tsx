import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { User } from "@shared/schema";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Coins } from "lucide-react";

export default function AdminPage() {
  const { toast } = useToast();
  const [grantAmounts, setGrantAmounts] = useState<Record<number, string>>({});

  const { data: users, isLoading } = useQuery<User[]>({
    queryKey: ["/api/admin/users"],
  });

  const grantMutation = useMutation({
    mutationFn: async ({ userId, amount }: { userId: number; amount: number }) => {
      await apiRequest("POST", "/api/admin/grant-coins", { userId, amount });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({
        title: "Success",
        description: "Coins granted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <h1 className="text-3xl font-bold mb-8 text-white">Admin Dashboard</h1>
      
      <div className="grid gap-6">
        {users?.map((user) => (
          <Card key={user.id} className="bg-zinc-900 border-zinc-800">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xl font-medium text-white">
                {user.username} {user.isAdmin && <span className="text-xs bg-red-500/20 text-red-500 px-2 py-1 rounded ml-2">ADMIN</span>}
              </CardTitle>
              <div className="text-sm text-zinc-400">
                Balance: ${(user.balance / 100).toFixed(2)}
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex gap-4 mt-4">
                <div className="flex-1">
                  <Input
                    type="number"
                    placeholder="Amount in cents (e.g. 1000 = $10.00)"
                    value={grantAmounts[user.id] || ""}
                    onChange={(e) => setGrantAmounts({ ...grantAmounts, [user.id]: e.target.value })}
                    className="bg-zinc-950 border-zinc-800 text-white"
                  />
                </div>
                <Button
                  onClick={() => {
                    const amount = parseInt(grantAmounts[user.id]);
                    if (isNaN(amount) || amount <= 0) {
                      toast({ title: "Invalid amount", variant: "destructive" });
                      return;
                    }
                    grantMutation.mutate({ userId: user.id, amount });
                  }}
                  disabled={grantMutation.isPending}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  <Coins className="w-4 h-4 mr-2" />
                  Grant Coins
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
