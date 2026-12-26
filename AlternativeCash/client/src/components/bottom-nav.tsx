import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Home, Send, QrCode, Store, BarChart3, Crown } from "lucide-react";

export default function BottomNav() {
  const [location, setLocation] = useLocation();
  const { user } = useAuth();

  if (!user) return null;

  const navItems = [
    { id: "home", label: "Inicio", icon: Home, path: "/dashboard" },
    { id: "send", label: "Enviar", icon: Send, path: "/send" },
    { id: "qr", label: "QR", icon: QrCode, path: "/qr" },
    { id: "insights", label: "Finanzas", icon: BarChart3, path: "/insights" },
    { id: "store", label: "Tienda", icon: Store, path: "/store" },
    ...(user.userType === "admin" 
      ? [{ id: "admin", label: "Admin", icon: Crown, path: "/admin" }]
      : []
    ),
  ];

  return (
    <div className="bottom-nav">
      <div className="flex justify-around py-2">
        {navItems.map((item) => {
          const isActive = location === item.path;
          const Icon = item.icon;
          
          return (
            <Button
              key={item.id}
              onClick={() => setLocation(item.path)}
              variant="ghost"
              size="sm"
              className={`flex min-w-0 flex-1 flex-col items-center px-1 py-2 ${
                isActive 
                  ? "text-red-600" 
                  : "text-gray-500 hover:text-red-600"
              }`}
            >
              <Icon className={`h-5 w-5 mb-1 ${isActive ? "text-red-600" : ""}`} />
              <span className={`text-xs font-medium ${isActive ? "text-red-600" : ""}`}>
                {item.label}
              </span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
