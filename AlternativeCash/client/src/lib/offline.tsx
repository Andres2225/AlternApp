import { createContext, useContext, useEffect, useState } from "react";

interface OfflineContextType {
  isOffline: boolean;
  lastSyncTime: Date | null;
  saveOfflineData: (key: string, data: any) => void;
  getOfflineData: (key: string) => any;
  clearOfflineData: (key: string) => void;
  addPendingTransaction: (transaction: any) => void;
  getPendingTransactions: () => any[];
  clearPendingTransactions: () => void;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);

  useEffect(() => {
    const handleOnline = () => {
      setIsOffline(false);
      setLastSyncTime(new Date());
      // Trigger sync when back online
      syncOfflineData();
    };

    const handleOffline = () => {
      setIsOffline(true);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Listen for custom sync events from service worker
    window.addEventListener('sync-offline-data', syncOfflineData);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('sync-offline-data', syncOfflineData);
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

  const addPendingTransaction = (transaction: any) => {
    try {
      const pending = getPendingTransactions();
      const newPending = [...pending, {
        ...transaction,
        id: `pending_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        status: 'pending'
      }];
      saveOfflineData('pending_transactions', newPending);
    } catch (error) {
      console.error("Failed to add pending transaction:", error);
    }
  };

  const getPendingTransactions = () => {
    return getOfflineData('pending_transactions') || [];
  };

  const clearPendingTransactions = () => {
    clearOfflineData('pending_transactions');
  };

  const syncOfflineData = async () => {
    if (isOffline) return;

    try {
      // Get pending transactions
      const pendingTransactions = getPendingTransactions();
      
      if (pendingTransactions.length === 0) return;

      console.log(`Syncing ${pendingTransactions.length} pending transactions...`);

      // Attempt to sync each pending transaction
      const syncPromises = pendingTransactions.map(async (transaction) => {
        try {
          const response = await fetch('/api/transactions', {
            method: 'POST',
            headers: { 
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              toEnrollment: transaction.toEnrollment,
              amount: transaction.amount,
              concept: transaction.concept
            }),
            credentials: 'include',
          });

          if (response.ok) {
            console.log('Successfully synced transaction:', transaction.id);
            return { success: true, transaction };
          } else {
            console.error('Failed to sync transaction:', transaction.id, response.statusText);
            return { success: false, transaction, error: response.statusText };
          }
        } catch (error) {
          console.error('Error syncing transaction:', transaction.id, error);
          return { success: false, transaction, error: (error as Error).message };
        }
      });

      const results = await Promise.all(syncPromises);
      const successful = results.filter(r => r.success);
      const failed = results.filter(r => !r.success);

      if (successful.length > 0) {
        console.log(`Successfully synced ${successful.length} transactions`);
        
        // Remove successfully synced transactions
        const remainingPending = pendingTransactions.filter(
          transaction => !successful.some(s => s.transaction.id === transaction.id)
        );
        
        if (remainingPending.length > 0) {
          saveOfflineData('pending_transactions', remainingPending);
        } else {
          clearPendingTransactions();
        }

        // Show success notification
        if (window.dispatchEvent) {
          window.dispatchEvent(new CustomEvent('offline-sync-success', {
            detail: { count: successful.length }
          }));
        }
      }

      if (failed.length > 0) {
        console.log(`Failed to sync ${failed.length} transactions`);
        // Show error notification
        if (window.dispatchEvent) {
          window.dispatchEvent(new CustomEvent('offline-sync-error', {
            detail: { count: failed.length }
          }));
        }
      }

    } catch (error) {
      console.error("Failed to sync offline data:", error);
    }
  };

  // Register for background sync if supported
  useEffect(() => {
    if ('serviceWorker' in navigator && 'sync' in window.ServiceWorkerRegistration.prototype) {
      navigator.serviceWorker.ready.then((registration) => {
        // Register for background sync
        return registration.sync.register('sync-transactions');
      }).catch((error) => {
        console.log('Background sync registration failed:', error);
      });
    }
  }, []);

  return (
    <OfflineContext.Provider value={{
      isOffline,
      lastSyncTime,
      saveOfflineData,
      getOfflineData,
      clearOfflineData,
      addPendingTransaction,
      getPendingTransactions,
      clearPendingTransactions,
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
