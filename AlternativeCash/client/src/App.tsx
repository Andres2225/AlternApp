import { Switch, Route } from "wouter";
import { lazy, Suspense } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "./lib/auth";
import { OfflineProvider } from "./lib/offline";

import WelcomePage from "@/pages/welcome";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";
import DashboardPage from "@/pages/dashboard";
import SendMoneyPage from "@/pages/send-money";
import QRCodePage from "@/pages/qr-code";
import StorePage from "@/pages/store";
import AdminPage from "@/pages/admin";
import TransactionHistoryPage from "@/pages/transaction-history";
import NewsPage from "@/pages/news";
import NotFound from "@/pages/not-found";

const InsightsPage = lazy(() => import("@/pages/insights"));

function Router() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-gray-500">Cargando…</div>}>
      <Switch>
        <Route path="/" component={WelcomePage} />
        <Route path="/login" component={LoginPage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/dashboard" component={DashboardPage} />
        <Route path="/send" component={SendMoneyPage} />
        <Route path="/qr" component={QRCodePage} />
        <Route path="/store" component={StorePage} />
        <Route path="/admin" component={AdminPage} />
        <Route path="/history" component={TransactionHistoryPage} />
        <Route path="/news" component={NewsPage} />
        <Route path="/insights" component={InsightsPage} />
        <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <OfflineProvider>
            <div className="app-container">
              <Toaster />
              <Router />
            </div>
          </OfflineProvider>
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
