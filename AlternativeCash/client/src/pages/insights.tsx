import { useState } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowLeft, BarChart3, CircleDollarSign, Plus, Target, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import BottomNav from "@/components/bottom-nav";
import { spendingCategories } from "@shared/finance";

interface Budget {
  id: number;
  category: string;
  monthlyLimit: string;
  spent: string;
}

interface SavingsGoal {
  id: number;
  name: string;
  targetAmount: string;
  savedAmount: string;
  targetDate: string | null;
}

interface SpendingOverview {
  monthly: { month: string; spent: string }[];
  categories: { category: string; spent: string }[];
}

const chartColors = ["#e11d48", "#f97316", "#eab308", "#0d9488"];
const formatAS = (value: string | number) =>
  `${Number(value).toLocaleString("es-CO", { maximumFractionDigits: 2 })} AS`;

export default function InsightsPage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [category, setCategory] = useState<(typeof spendingCategories)[number]>("Alimentos");
  const [monthlyLimit, setMonthlyLimit] = useState("");
  const [goalName, setGoalName] = useState("");
  const [goalTarget, setGoalTarget] = useState("");
  const [goalDate, setGoalDate] = useState("");
  const [goalAmounts, setGoalAmounts] = useState<Record<number, string>>({});

  const { data: budgets = [], isLoading: budgetsLoading } = useQuery<Budget[]>({
    queryKey: ["/api/budgets"],
    enabled: !!user,
  });
  const { data: goals = [], isLoading: goalsLoading } = useQuery<SavingsGoal[]>({
    queryKey: ["/api/goals"],
    enabled: !!user,
  });
  const { data: overview } = useQuery<SpendingOverview>({
    queryKey: ["/api/insights"],
    enabled: !!user,
  });

  const refreshFinances = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/budgets"] });
    queryClient.invalidateQueries({ queryKey: ["/api/insights"] });
    queryClient.invalidateQueries({ queryKey: ["/api/goals"] });
    queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
  };

  const { mutate: saveBudget, isPending: isSavingBudget } = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/budgets", { category, monthlyLimit }),
    onSuccess: () => {
      refreshFinances();
      setMonthlyLimit("");
      toast({ title: "Presupuesto guardado", description: `Límite mensual para ${category} actualizado.` });
    },
    onError: (error: Error) => toast({ title: "No se pudo guardar", description: error.message, variant: "destructive" }),
  });

  const { mutate: removeBudget } = useMutation({
    mutationFn: async (id: number) => apiRequest("DELETE", `/api/budgets/${id}`),
    onSuccess: refreshFinances,
    onError: (error: Error) => toast({ title: "No se pudo eliminar", description: error.message, variant: "destructive" }),
  });

  const { mutate: createGoal, isPending: isCreatingGoal } = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/goals", {
      name: goalName,
      targetAmount: goalTarget,
      ...(goalDate ? { targetDate: new Date(`${goalDate}T23:59:59.000Z`).toISOString() } : {}),
    }),
    onSuccess: () => {
      refreshFinances();
      setGoalName("");
      setGoalTarget("");
      setGoalDate("");
      toast({ title: "Meta creada", description: "Tu nueva meta de ahorro ya está lista." });
    },
    onError: (error: Error) => toast({ title: "No se pudo crear", description: error.message, variant: "destructive" }),
  });

  const { mutate: moveSavings, isPending: isMovingSavings } = useMutation({
    mutationFn: async ({ id, direction }: { id: number; direction: "deposit" | "withdrawal" }) =>
      apiRequest("POST", `/api/goals/${id}/${direction}`, { amount: goalAmounts[id] }),
    onSuccess: () => {
      refreshFinances();
      setGoalAmounts({});
      toast({ title: "Ahorros actualizados", description: "El saldo de tu meta se actualizó correctamente." });
    },
    onError: (error: Error) => toast({ title: "No se pudo actualizar", description: error.message, variant: "destructive" }),
  });

  if (!user) return null;

  const monthlyChartData = (overview?.monthly || []).map((item) => ({
    ...item,
    label: new Date(`${item.month}-01T00:00:00.000Z`).toLocaleDateString("es-CO", { month: "short", timeZone: "UTC" }),
  }));

  return (
    <div className="min-h-screen bg-gray-50 px-4 pb-24 pt-8 animate-fade-in">
      <div className="mb-6 flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => setLocation("/dashboard")} aria-label="Volver al inicio">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <p className="text-sm font-medium text-red-600">Tu dinero, con intención</p>
          <h1 className="text-2xl font-bold text-gray-900">Finanzas</h1>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-red-600" />
            <h2 className="font-semibold text-gray-900">Gastos de los últimos 6 meses</h2>
          </div>
          <div className="h-64">
            {monthlyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} />
                  <YAxis axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => formatAS(String(value))} />
                  <Bar dataKey="spent" name="Gasto" fill="#e11d48" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">Aún no hay movimientos para analizar.</div>
            )}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center gap-2">
            <CircleDollarSign className="h-5 w-5 text-red-600" />
            <h2 className="font-semibold text-gray-900">Gasto por categoría este mes</h2>
          </div>
          <div className="h-64">
            {overview?.categories.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={overview.categories} dataKey="spent" nameKey="category" innerRadius={58} outerRadius={88} paddingAngle={3}>
                    {overview.categories.map((item, index) => <Cell key={item.category} fill={chartColors[index % chartColors.length]} />)}
                  </Pie>
                  <Tooltip formatter={(value) => formatAS(String(value))} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-gray-500">Tus categorías aparecerán al realizar movimientos.</div>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-2">
            {(overview?.categories || []).map((item, index) => (
              <span key={item.category} className="flex items-center gap-2 text-xs text-gray-600">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                {item.category}: {formatAS(item.spent)}
              </span>
            ))}
          </div>
        </Card>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <CircleDollarSign className="h-5 w-5 text-red-600" />
          <h2 className="text-lg font-semibold text-gray-900">Presupuestos mensuales</h2>
        </div>
        <Card className="mb-4 p-4">
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(event) => { event.preventDefault(); saveBudget(); }}
          >
            <div>
              <Label htmlFor="budget-category">Categoría</Label>
              <select
                id="budget-category"
                value={category}
                onChange={(event) => setCategory(event.target.value as (typeof spendingCategories)[number])}
                className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {spendingCategories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="budget-limit">Límite mensual (AS)</Label>
              <Input id="budget-limit" type="number" min="0.01" step="0.01" value={monthlyLimit} onChange={(event) => setMonthlyLimit(event.target.value)} required />
            </div>
            <Button type="submit" disabled={isSavingBudget}>
              <Plus className="mr-1 h-4 w-4" /> Guardar límite
            </Button>
          </form>
        </Card>
        {budgetsLoading ? <p className="text-sm text-gray-500">Cargando presupuestos…</p> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {budgets.map((budget) => {
              const limit = Number(budget.monthlyLimit);
              const spent = Number(budget.spent);
              const percent = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
              return (
                <Card key={budget.id} className="p-4">
                  <div className="mb-3 flex items-start justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900">{budget.category}</h3>
                      <p className="text-sm text-gray-500">{formatAS(spent)} de {formatAS(limit)}</p>
                    </div>
                    <Button size="icon" variant="ghost" aria-label={`Eliminar presupuesto de ${budget.category}`} onClick={() => removeBudget(budget.id)}>
                      <Trash2 className="h-4 w-4 text-gray-500" />
                    </Button>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className={`h-full rounded-full ${spent > limit ? "bg-red-600" : "bg-emerald-500"}`} style={{ width: `${percent}%` }} />
                  </div>
                  <p className={`mt-2 text-xs ${spent > limit ? "text-red-600" : "text-gray-500"}`}>
                    {spent > limit ? `Excediste el límite por ${formatAS(spent - limit)}` : `Disponible: ${formatAS(limit - spent)}`}
                  </p>
                </Card>
              );
            })}
            {!budgets.length && <Card className="p-6 text-center text-sm text-gray-500 sm:col-span-2">Crea un límite por categoría para seguir tus gastos.</Card>}
          </div>
        )}
      </section>

      <section className="mt-6">
        <div className="mb-3 flex items-center gap-2">
          <Target className="h-5 w-5 text-red-600" />
          <h2 className="text-lg font-semibold text-gray-900">Metas de ahorro</h2>
        </div>
        <Card className="mb-4 p-4">
          <form
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"
            onSubmit={(event) => { event.preventDefault(); createGoal(); }}
          >
            <div>
              <Label htmlFor="goal-name">Nombre de la meta</Label>
              <Input id="goal-name" value={goalName} onChange={(event) => setGoalName(event.target.value)} maxLength={80} required placeholder="Ej. Excursión de curso" />
            </div>
            <div>
              <Label htmlFor="goal-target">Objetivo (AS)</Label>
              <Input id="goal-target" type="number" min="0.01" step="0.01" value={goalTarget} onChange={(event) => setGoalTarget(event.target.value)} required />
            </div>
            <div>
              <Label htmlFor="goal-date">Fecha objetivo (opcional)</Label>
              <Input id="goal-date" type="date" value={goalDate} onChange={(event) => setGoalDate(event.target.value)} min={new Date().toISOString().slice(0, 10)} />
            </div>
            <Button type="submit" disabled={isCreatingGoal} className="self-end">
              <Plus className="mr-1 h-4 w-4" /> Crear meta
            </Button>
          </form>
        </Card>
        {goalsLoading ? <p className="text-sm text-gray-500">Cargando metas…</p> : (
          <div className="grid gap-3 lg:grid-cols-2">
            {goals.map((goal) => {
              const target = Number(goal.targetAmount);
              const saved = Number(goal.savedAmount);
              const percent = target > 0 ? Math.min((saved / target) * 100, 100) : 0;
              return (
                <Card key={goal.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-medium text-gray-900">{goal.name}</h3>
                      <p className="text-sm text-gray-500">{formatAS(saved)} ahorrados de {formatAS(target)}</p>
                    </div>
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700">{Math.round(percent)}%</span>
                  </div>
                  <div className="my-3 h-2 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-rose-500" style={{ width: `${percent}%` }} />
                  </div>
                  {goal.targetDate && <p className="mb-3 text-xs text-gray-500">Fecha objetivo: {new Date(goal.targetDate).toLocaleDateString("es-CO")}</p>}
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="number"
                      aria-label={`Monto para ${goal.name}`}
                      min="0.01"
                      step="0.01"
                      value={goalAmounts[goal.id] || ""}
                      onChange={(event) => setGoalAmounts((previous) => ({ ...previous, [goal.id]: event.target.value }))}
                      placeholder="Monto AS"
                      className="min-w-28 flex-1"
                    />
                    <Button size="sm" disabled={isMovingSavings || !goalAmounts[goal.id]} onClick={() => moveSavings({ id: goal.id, direction: "deposit" })}>Ahorrar</Button>
                    <Button size="sm" variant="outline" disabled={isMovingSavings || !goalAmounts[goal.id]} onClick={() => moveSavings({ id: goal.id, direction: "withdrawal" })}>Retirar</Button>
                  </div>
                </Card>
              );
            })}
            {!goals.length && <Card className="p-6 text-center text-sm text-gray-500 lg:col-span-2">Crea una meta y separa saldo para acercarte a ella.</Card>}
          </div>
        )}
      </section>

      <BottomNav />
    </div>
  );
}
