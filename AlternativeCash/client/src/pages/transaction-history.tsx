import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import BottomNav from "@/components/bottom-nav";
import { ArrowLeft, Send, ArrowUpRight, ArrowDownLeft } from "lucide-react";

interface HistoryTransaction {
  id: number;
  fromUserId: number;
  toUserId: number;
  amount: string;
  concept?: string | null;
  createdAt: string;
  fromUser?: { name: string; enrollmentNumber: string } | null;
  toUser?: { name: string; enrollmentNumber: string } | null;
}

export default function TransactionHistoryPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { isOffline, getOfflineData } = useOffline();

  const { data: transactions = [], isLoading } = useQuery<HistoryTransaction[]>({
    queryKey: ["/api/transactions"],
    enabled: !!user && !isOffline,
  });

  if (!user) {
    return null;
  }

  const displayTransactions: HistoryTransaction[] = isOffline ? getOfflineData('transactions') || [] : transactions;

  if (isLoading && !isOffline) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 pt-16 pb-20 animate-fade-in">
      <div className="flex items-center mb-6">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setLocation("/dashboard")}
          className="mr-4 p-2 hover:bg-gray-100 rounded-lg"
        >
          <ArrowLeft className="h-5 w-5 text-gray-600" />
        </Button>
        <h2 className="text-xl font-bold text-gray-900">Historial de Transacciones</h2>
      </div>

      {/* Balance Summary */}
      <Card className="p-4 mb-6 bg-gradient-to-r from-red-600 to-red-700 text-white">
        <div className="text-center">
          <p className="text-red-100 text-sm mb-1">Saldo Actual</p>
          <p className="text-2xl font-bold">
            {parseFloat(user.balance).toLocaleString()} AS
          </p>
        </div>
      </Card>

      {/* Transactions List */}
      <div className="space-y-3">
        {displayTransactions.length === 0 ? (
          <Card className="p-8 text-center text-gray-500">
            <Send className="h-12 w-12 mx-auto mb-4 text-gray-300" />
            <p className="text-lg font-medium mb-2">No hay transacciones</p>
            <p>Tus movimientos aparecerán aquí</p>
          </Card>
        ) : (
          displayTransactions.map((transaction) => {
            const isReceived = transaction.toUserId === user.id;
            const isOutgoing = transaction.fromUserId === user.id;
            
            return (
              <Card key={transaction.id} className="p-4 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-3">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      isReceived ? "bg-green-100" : "bg-red-100"
                    }`}>
                      {isReceived ? (
                        <ArrowDownLeft className="h-6 w-6 text-green-600" />
                      ) : (
                        <ArrowUpRight className="h-6 w-6 text-red-600" />
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-1">
                        <p className="font-medium text-gray-900">
                          {isReceived 
                            ? `Recibido de ${transaction.fromUser?.enrollmentNumber || 'Usuario'}` 
                            : `Enviado a ${transaction.toUser?.enrollmentNumber || 'Usuario'}`
                          }
                        </p>
                      </div>
                      <p className="text-sm text-gray-600">
                        {transaction.fromUser?.name || transaction.toUser?.name || 'Usuario'}
                      </p>
                      {transaction.concept && (
                        <p className="text-xs text-gray-500 mt-1">
                          Concepto: {transaction.concept}
                        </p>
                      )}
                      <p className="text-xs text-gray-400 mt-1">
                        {new Date(transaction.createdAt).toLocaleString('es-CO', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${
                      isReceived ? "text-green-600" : "text-red-600"
                    }`}>
                      {isReceived ? "+" : "-"}
                      {parseFloat(transaction.amount).toLocaleString()} AS
                    </p>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {isOffline && displayTransactions.length > 0 && (
        <Card className="mt-6 p-4 bg-yellow-50 border-yellow-200">
          <p className="text-sm text-yellow-800 text-center">
            📱 Mostrando datos guardados localmente. Conéctate para ver la información más actualizada.
          </p>
        </Card>
      )}

      <BottomNav />
    </div>
  );
}
