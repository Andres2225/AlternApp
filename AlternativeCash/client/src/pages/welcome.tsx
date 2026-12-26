import { useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export default function WelcomePage() {
  const [, setLocation] = useLocation();
  const { user, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && user) {
      setLocation("/dashboard");
    }
  }, [user, isLoading, setLocation]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-red-600 to-red-800 text-white px-6 animate-fade-in">
      {/* Red rose logo */}
      <div className="mb-8">
        <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center rose-shadow">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" className="text-red-600">
            <path
              d="M12 2C13.1 2 14 2.9 14 4C14 5.1 13.1 6 12 6C10.9 6 10 5.1 10 4C10 2.9 10.9 2 12 2M21 9C21 7 19 5.5 16.5 5.5C13.5 5.5 12 7 12 7S10.5 5.5 7.5 5.5C5 5.5 3 7 3 9C3 11.5 12 22 12 22S21 11.5 21 9Z"
              fill="currentColor"
            />
          </svg>
        </div>
      </div>
      
      <h1 className="text-4xl font-bold mb-2 text-center">AlternApp</h1>
      <p className="text-red-100 text-center mb-8 text-lg">Billetera Digital Escolar</p>
      <p className="text-red-200 text-center mb-12 text-sm px-4">
        Maneja tus Alternativos Santarrosanos de forma segura y fácil
      </p>
      
      <div className="w-full max-w-sm space-y-4">
        <Button
          onClick={() => setLocation("/login")}
          className="w-full bg-white text-red-600 py-4 rounded-xl font-semibold text-lg shadow-lg hover:bg-gray-50 transition-colors h-auto"
        >
          Iniciar Sesión
        </Button>
        <Button
          onClick={() => setLocation("/register")}
          variant="outline"
          className="w-full border-2 border-white text-white py-4 rounded-xl font-semibold text-lg hover:bg-white hover:text-red-600 transition-colors h-auto bg-transparent"
        >
          Registrarse
        </Button>
        <p className="text-center text-red-200 text-xs mt-6">
          <i className="fas fa-shield-alt mr-1"></i>
          Aplicación segura y certificada
        </p>
      </div>
    </div>
  );
}
