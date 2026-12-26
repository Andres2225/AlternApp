import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import BottomNav from "@/components/bottom-nav";
import { Bell, LogOut, Send, QrCode, History, Store, BarChart3, ShieldCheck } from "lucide-react";

interface DashboardTransaction {
  id: number;
  fromUserId: number;
  toUserId: number;
  amount: string;
  createdAt: string;
  fromUser?: { name?: string; enrollmentNumber?: string } | null;
  toUser?: { name?: string; enrollmentNumber?: string } | null;
}

interface DashboardNews {
  id: number;
  title: string;
  content: string;
  createdAt: string;
}

interface ExchangeRate {
  value: string;
}

export default function DashboardPage() {
  const [, setLocation] = useLocation();
  const { user, isLoading: authLoading, logout } = useAuth();
  const { isOffline, getOfflineData, saveOfflineData } = useOffline();

  const { data: transactions = [] } = useQuery<DashboardTransaction[]>({
    queryKey: ["/api/transactions"],
    enabled: !!user && !isOffline,
  });

  const { data: exchangeRate = "300" } = useQuery<string | ExchangeRate>({
    queryKey: ["/api/config/exchange_rate"],
    enabled: !!user && !isOffline,
  });

  const { data: news = [] } = useQuery<DashboardNews[]>({
    queryKey: ["/api/news"],
    enabled: !!user && !isOffline,
  });

  useEffect(() => {
    if (!authLoading && !user) {
      setLocation("/");
    }
  }, [user, authLoading, setLocation]);

  useEffect(() => {
    // Save user data for offline access
    if (user && !isOffline) {
      saveOfflineData('user', user);
      saveOfflineData('transactions', transactions);
      saveOfflineData('exchange_rate', exchangeRate);
    }
  }, [user, transactions, exchangeRate, isOffline, saveOfflineData]);

  if (authLoading || !user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
      </div>
    );
  }

  const offlineUser = isOffline ? getOfflineData('user') || user : user;
  const offlineTransactions: DashboardTransaction[] = isOffline ? getOfflineData('transactions') || [] : transactions;
  const offlineExchangeRate = isOffline ? getOfflineData('exchange_rate') || "300" : exchangeRate;

  const balanceInCOP = (parseFloat(offlineUser.balance) * parseFloat(offlineExchangeRate.value || offlineExchangeRate)).toLocaleString('es-CO');
  const recentTransactions = offlineTransactions.slice(0, 3);

  return (
    <div className="min-h-screen bg-gray-50 pb-20 animate-fade-in">
      {/* Header */}
      <div className="bg-red-600 text-white p-4 pt-12 pb-6">
        <div className="mx-auto mb-4 flex max-w-5xl items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-white rounded-full flex items-center justify-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-red-600">
                <path
                  d="M12 2C13.1 2 14 2.9 14 4C14 5.1 13.1 6 12 6C10.9 6 10 5.1 10 4C10 2.9 10.9 2 12 2M21 9C21 7 19 5.5 16.5 5.5C13.5 5.5 12 7 12 7S10.5 5.5 7.5 5.5C5 5.5 3 7 3 9C3 11.5 12 22 12 22S21 11.5 21 9Z"
                  fill="currentColor"
                />
              </svg>
            </div>
            <div>
              <p className="text-sm opacity-90">Bienvenido</p>
              <p className="font-semibold">{offlineUser.name}</p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="ghost"
              size="sm"
              className="p-2 hover:bg-red-700 rounded-lg text-white"
            >
              <Bell className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="p-2 hover:bg-red-700 rounded-lg text-white"
              aria-label="Cerrar sesión"
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
        
        <div className="text-center">
          <p className="text-sm opacity-90 mb-1">Matrícula</p>
          <p className="text-lg font-bold">{offlineUser.enrollmentNumber}</p>
        </div>
      </div>

      {/* Balance Card */}
      <div className="mx-auto -mt-4 mb-6 max-w-5xl px-4">
        <div className="balance-card text-white p-6 rounded-2xl rose-shadow">
          <div className="flex justify-between items-start mb-4">
            <div>
              <p className="text-red-100 text-sm">Saldo Disponible</p>
              <p className="text-3xl font-bold">{parseFloat(offlineUser.balance).toLocaleString()} AS</p>
            </div>
            <div className="text-right">
              <p className="text-red-100 text-sm">Equivalente</p>
              <p className="text-xl font-semibold">${balanceInCOP} COP</p>
            </div>
          </div>
          
          <div className="flex justify-between text-center">
            <Button
              onClick={() => setLocation("/send")}
              disabled={isOffline}
              className="flex-1 bg-white bg-opacity-20 py-3 rounded-xl mr-2 hover:bg-opacity-30 transition-colors flex flex-col items-center space-y-1 h-auto"
            >
              <Send className="h-5 w-5" />
              <span className="text-sm">Enviar</span>
            </Button>
            <Button
              onClick={() => setLocation("/qr")}
              className="flex-1 bg-white bg-opacity-20 py-3 rounded-xl ml-2 hover:bg-opacity-30 transition-colors flex flex-col items-center space-y-1 h-auto"
            >
              <QrCode className="h-5 w-5" />
              <span className="text-sm">QR</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="px-4 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Acciones Rápidas</h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <Button
            onClick={() => setLocation("/history")}
            variant="outline"
            className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col items-center space-y-2 h-auto"
          >
            <History className="h-8 w-8 text-red-600" />
            <div className="text-center">
              <p className="font-medium text-gray-900">Historial</p>
              <p className="text-xs text-gray-500">Ver movimientos</p>
            </div>
          </Button>
          <Button
            onClick={() => setLocation("/store")}
            variant="outline"
            className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col items-center space-y-2 h-auto"
          >
            <Store className="h-8 w-8 text-red-600" />
            <div className="text-center">
              <p className="font-medium text-gray-900">Tienda</p>
              <p className="text-xs text-gray-500">Comprar productos</p>
            </div>
          </Button>
          <Button
            onClick={() => setLocation("/insights")}
            variant="outline"
            className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col items-center space-y-2 h-auto"
          >
            <BarChart3 className="h-8 w-8 text-red-600" />
            <div className="text-center">
              <p className="font-medium text-gray-900">Finanzas</p>
              <p className="text-xs text-gray-500">Presupuestos y metas</p>
            </div>
          </Button>
          {user.userType === "admin" && (
            <Button
              onClick={() => setLocation("/admin")}
              variant="outline"
              className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow flex flex-col items-center space-y-2 h-auto"
            >
              <ShieldCheck className="h-8 w-8 text-red-600" />
              <div className="text-center">
                <p className="font-medium text-gray-900">Administración</p>
                <p className="text-xs text-gray-500">Gestiona la comunidad</p>
              </div>
            </Button>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="px-4 mb-6">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Movimientos Recientes</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setLocation("/history")}
            className="text-red-600 text-sm font-medium"
          >
            Ver todos
          </Button>
        </div>
        
        <div className="space-y-3">
          {recentTransactions.length === 0 ? (
            <Card className="p-4 text-center text-gray-500">
              <p>No hay transacciones recientes</p>
            </Card>
          ) : (
            recentTransactions.map((transaction) => (
              <Card key={transaction.id} className="p-4">
                <div className="flex justify-between items-center">
                  <div className="flex items-center space-x-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      transaction.toUserId === offlineUser.id 
                        ? "bg-green-100" 
                        : "bg-red-100"
                    }`}>
                      <Send className={`h-5 w-5 ${
                        transaction.toUserId === offlineUser.id 
                          ? "text-green-600 rotate-180" 
                          : "text-red-600"
                      }`} />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {transaction.toUserId === offlineUser.id 
                          ? `Recibido de ${transaction.fromUser?.enrollmentNumber || 'Usuario'}`
                          : `Enviado a ${transaction.toUser?.enrollmentNumber || 'Usuario'}`
                        }
                      </p>
                      <p className="text-sm text-gray-500">
                        {new Date(transaction.createdAt).toLocaleDateString('es-CO')}
                      </p>
                    </div>
                  </div>
                  <p className={`font-semibold ${
                    transaction.toUserId === offlineUser.id 
                      ? "text-green-600" 
                      : "text-red-600"
                  }`}>
                    {transaction.toUserId === offlineUser.id ? "+" : "-"}
                    {parseFloat(transaction.amount).toLocaleString()} AS
                  </p>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* News Section */}
      {news.length > 0 && (
        <div className="px-4 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900">Noticias del Colegio</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation("/news")}
              className="text-red-600 text-sm font-medium"
            >
              Ver todas
            </Button>
          </div>
          <Card className="p-4">
            <div className="flex items-start space-x-3">
              <div className="w-8 h-8 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                <Bell className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1">
                <h4 className="font-medium text-gray-900 mb-1">{news[0]?.title}</h4>
                <p className="text-sm text-gray-600 mb-2 line-clamp-2">{news[0]?.content}</p>
                <p className="text-xs text-gray-400">
                  {news[0]?.createdAt && new Date(news[0].createdAt).toLocaleDateString('es-CO')}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
