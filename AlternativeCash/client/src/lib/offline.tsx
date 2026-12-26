import { createContext, useContext, useEffect, useState } from "react";

interface OfflineContextType {
  isOffline: boolean;
  lastSyncTime: Date | null;
  saveOfflineData: (key: string, data: any) => void;
  getOfflineData: (key: string) => any;
  clearOfflineData: (key: string) => void;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setLastSyncTime(new Date());
    };

    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const saveOfflineData = (key: string, data: any) => {
    try {
      const item = {
        data,
        timestamp: new Date().toISOString(),
        version: '1.0'
      };
      localStorage.setItem(`alternapp_offline_${key}`, JSON.stringify(item));
    } catch (error) {
      console.error("Failed to save offline data:", error);
    }
  };

  const getOfflineData = (key: string) => {
    try {
      const stored = localStorage.getItem(`alternapp_offline_${key}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        return parsed.data;
      }
    } catch (error) {
      console.error("Failed to get offline data:", error);
    }
    return null;
  };

  const clearOfflineData = (key: string) => {
    try {
      localStorage.removeItem(`alternapp_offline_${key}`);
    } catch (error) {
      console.error("Failed to clear offline data:", error);
    }
  };

  return (
    <OfflineContext.Provider value={{
      isOffline,
      lastSyncTime,
      saveOfflineData,
      getOfflineData,
      clearOfflineData,
    }}>
      {children}
      {isOffline && (
        <div className="status-bar">
          <div className="bg-gray-800 text-white px-4 py-2 text-center text-sm">
            <i className="fas fa-wifi-slash mr-2"></i>
            Modo sin conexión - Funcionalidad limitada
          </div>
        </div>
      )}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error("useOffline must be used within an OfflineProvider");
  }
  return context;
}
