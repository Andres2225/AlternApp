import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useOffline } from "@/lib/offline";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import BottomNav from "@/components/bottom-nav";
import { ArrowLeft, QrCode, Wallet } from "lucide-react";
import { spendingCategories } from "@shared/finance";

export default function SendMoneyPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { isOffline } = useOffline();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [toEnrollment, setToEnrollment] = useState("");
  const [amount, setAmount] = useState("");
  const [concept, setConcept] = useState("");
  const [category, setCategory] = useState<(typeof spendingCategories)[number]>("Otros");
  const [recipientInfo, setRecipientInfo] = useState<{ name: string; enrollmentNumber: string } | null>(null);

  const { data: exchangeRate = "300" } = useQuery<string | { value: string }>({
    queryKey: ["/api/config/exchange_rate"],
    enabled: !!user && !isOffline,
  });

  const { mutate: lookupUser, isPending: isLookingUp } = useMutation({
    mutationFn: async (enrollment: string) => {
      const response = await apiRequest("GET", `/api/users/enrollment/${enrollment}`);
      return response.json();
    },
    onSuccess: (data) => {
      setRecipientInfo(data);
    },
    onError: () => {
      setRecipientInfo(null);
      toast({
        title: "Error",
        description: "Usuario no encontrado",
        variant: "destructive",
      });
    },
  });

  const { mutate: sendMoney, isPending: isSending } = useMutation({
    mutationFn: async (data: { toEnrollment: string; amount: string; concept?: string; category: string }) => {
      if (isOffline) {
        throw new Error("Conéctate a Internet para confirmar la transferencia.");
      }

      const response = await apiRequest("POST", "/api/transactions", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Éxito",
        description: "Dinero enviado correctamente",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/transactions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/insights"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budgets"] });
      setLocation("/dashboard");
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Error al enviar dinero",
        variant: "destructive",
      });
    },
  });

  const handleLookupUser = () => {
    const enrollment = toEnrollment.trim().toUpperCase();
    if (enrollment && !isOffline) {
      lookupUser(enrollment);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!toEnrollment || !amount) {
      toast({
        title: "Error",
        description: "Por favor completa todos los campos requeridos",
        variant: "destructive",
      });
      return;
    }

    const transferAmount = parseFloat(amount);
    const userBalance = parseFloat(user?.balance || "0");

    if (transferAmount <= 0) {
      toast({
        title: "Error",
        description: "El monto debe ser mayor a 0",
        variant: "destructive",
      });
      return;
    }

    if (transferAmount > userBalance) {
      toast({
        title: "Error",
        description: "Saldo insuficiente",
        variant: "destructive",
      });
      return;
    }

    if (toEnrollment === user?.enrollmentNumber) {
      toast({
        title: "Error",
        description: "No puedes enviarte dinero a ti mismo",
        variant: "destructive",
      });
      return;
    }

    sendMoney({ toEnrollment: toEnrollment.trim().toUpperCase(), amount, concept, category });
  };

  const currentExchangeRate = typeof exchangeRate === "string" ? exchangeRate : exchangeRate.value;
  const amountInCOP = amount ? (parseFloat(amount) * parseFloat(currentExchangeRate || "300")).toLocaleString('es-CO') : "0";
  const remainingBalance = amount ? (parseFloat(user?.balance || "0") - parseFloat(amount)).toLocaleString() : user?.balance || "0";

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
        <h2 className="text-xl font-bold text-gray-900">Enviar Dinero</h2>
      </div>

      <div className="mb-6">
        <Card className="bg-red-50 p-4 rounded-xl border border-red-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-red-600 font-medium">Saldo Disponible</p>
              <p className="text-2xl font-bold text-red-700">
                {parseFloat(user?.balance || "0").toLocaleString()} AS
              </p>
            </div>
            <Wallet className="h-8 w-8 text-red-600" />
          </div>
        </Card>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <Label className="block text-sm font-medium text-gray-700 mb-2">
            Matrícula del Destinatario
          </Label>
          <div className="relative">
            <Input
              type="text"
              value={toEnrollment}
              onChange={(e) => {
                setToEnrollment(e.target.value);
                setRecipientInfo(null);
              }}
              onBlur={handleLookupUser}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 pr-12"
              placeholder="MAT-0000"
              required
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setLocation("/qr")}
              className="absolute right-3 top-3 text-red-600 hover:text-red-700 p-0 h-auto"
            >
              <QrCode className="h-5 w-5" />
            </Button>
          </div>
          {isLookingUp && (
            <p className="text-xs text-gray-500 mt-1">Buscando usuario...</p>
          )}
          {recipientInfo && (
            <p className="text-xs text-green-600 mt-1">
              ✓ {recipientInfo.name} ({recipientInfo.enrollmentNumber})
            </p>
          )}
          <p className="text-xs text-gray-500 mt-1">
            Escanea el código QR o ingresa la matrícula manualmente
          </p>
        </div>

        <div>
          <Label className="block text-sm font-medium text-gray-700 mb-2">
            Monto a Enviar
          </Label>
          <div className="relative">
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500 pr-12"
              placeholder="0"
              min="0"
              step="0.01"
              required
            />
            <span className="absolute right-4 top-3 text-gray-500 font-medium">AS</span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Equivalente: ${amountInCOP} COP
          </p>
        </div>

        <div>
          <Label className="block text-sm font-medium text-gray-700 mb-2">
            Categoría del gasto
          </Label>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as (typeof spendingCategories)[number])}
            className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            {spendingCategories.map((option) => <option key={option} value={option}>{option}</option>)}
          </select>
        </div>

        <div>
          <Label className="block text-sm font-medium text-gray-700 mb-2">
            Concepto (Opcional)
          </Label>
          <Input
            type="text"
            value={concept}
            onChange={(e) => setConcept(e.target.value)}
            className="w-full px-4 py-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-red-500"
            placeholder="Pago de almuerzo, préstamo, etc."
          />
        </div>

        <Card className="bg-gray-50 p-4 rounded-xl">
          <h4 className="font-medium text-gray-900 mb-2">Resumen de la Transacción</h4>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Destinatario:</span>
              <span className="font-medium">
                {recipientInfo ? `${recipientInfo.name} (${recipientInfo.enrollmentNumber})` : "-"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Monto:</span>
              <span className="font-medium">{amount || "0"} AS</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Saldo restante:</span>
              <span className="font-medium">{remainingBalance} AS</span>
            </div>
          </div>
        </Card>

        <div className="space-y-3">
          <Button
            type="submit"
            disabled={isSending || isOffline || !toEnrollment || !amount}
            className="w-full bg-red-600 text-white py-4 rounded-xl font-semibold hover:bg-red-700 transition-colors h-auto"
          >
            {isSending ? "Enviando..." : "Enviar Dinero"}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setLocation("/dashboard")}
            className="w-full border border-gray-300 text-gray-700 py-4 rounded-xl font-semibold hover:bg-gray-50 transition-colors h-auto"
          >
            Cancelar
          </Button>
        </div>
      </form>

      <BottomNav />
    </div>
  );
}
