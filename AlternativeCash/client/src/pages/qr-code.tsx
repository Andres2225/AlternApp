import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import BottomNav from "@/components/bottom-nav";
import QRGenerator from "@/components/qr-generator";
import QRScanner from "@/components/qr-scanner";
import { ArrowLeft } from "lucide-react";

export default function QRCodePage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<"generate" | "scan">("generate");

  if (!user) {
    return null;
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
        <h2 className="text-xl font-bold text-gray-900">Código QR</h2>
      </div>

      <div className="text-center mb-8">
        <div className="inline-flex space-x-1 bg-gray-100 p-1 rounded-lg mb-6">
          <Button
            onClick={() => setActiveTab("generate")}
            variant={activeTab === "generate" ? "default" : "ghost"}
            className={`px-4 py-2 font-medium rounded-md ${
              activeTab === "generate"
                ? "bg-white text-red-600 shadow-sm"
                : "text-gray-600 hover:bg-white hover:shadow-sm"
            }`}
          >
            Mi QR
          </Button>
          <Button
            onClick={() => setActiveTab("scan")}
            variant={activeTab === "scan" ? "default" : "ghost"}
            className={`px-4 py-2 font-medium rounded-md ${
              activeTab === "scan"
                ? "bg-white text-red-600 shadow-sm"
                : "text-gray-600 hover:bg-white hover:shadow-sm"
            }`}
          >
            Escanear
          </Button>
        </div>
      </div>

      {activeTab === "generate" ? (
        <QRGenerator user={user} />
      ) : (
        <QRScanner onScanSuccess={(enrollment) => {
          setLocation(`/send?enrollment=${enrollment}`);
        }} />
      )}

      <BottomNav />
    </div>
  );
}
