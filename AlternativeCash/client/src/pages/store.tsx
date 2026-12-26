import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import BottomNav from "@/components/bottom-nav";
import { ArrowLeft, ShoppingCart, Plus } from "lucide-react";
import { useOffline } from "@/lib/offline";

interface Product {
  id: number;
  name: string;
  description: string;
  price: string;
  stock: number;
  category: string;
  imageUrl?: string;
}

export default function StorePage() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { isOffline } = useOffline();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [selectedCategory, setSelectedCategory] = useState("Todos");
  const [cart, setCart] = useState<{ [key: number]: number }>({});

  const { data: products = [], isLoading } = useQuery<Product[]>({
    queryKey: ["/api/products"],
    enabled: !!user,
  });

  const { mutate: purchaseProduct, isPending } = useMutation({
    mutationFn: async ({ productId, quantity }: { productId: number; quantity: number }) => {
      const response = await apiRequest("POST", "/api/purchases", { productId, quantity });
      return response.json();
    },
    onSuccess: (purchase) => {
      toast({
        title: "Compra Exitosa",
        description: `Código de recibo: ${purchase.receiptCode}. Preséntalo para retirar tu producto.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/insights"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budgets"] });
      setCart({});
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Error al realizar la compra",
        variant: "destructive",
      });
    },
  });

  const { mutate: checkout, isPending: isCheckingOut } = useMutation({
    mutationFn: async () => {
      const items = Object.entries(cart)
        .filter(([, quantity]) => quantity > 0)
        .map(([productId, quantity]) => ({ productId: Number(productId), quantity }));
      const response = await apiRequest("POST", "/api/checkout", { items });
      return response.json() as Promise<{ receiptCode: string }[]>;
    },
    onSuccess: (purchases) => {
      toast({
        title: "Compra completada",
        description: `Recibos: ${purchases.map((purchase) => purchase.receiptCode).join(", ")}`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/me"] });
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      queryClient.invalidateQueries({ queryKey: ["/api/purchases"] });
      queryClient.invalidateQueries({ queryKey: ["/api/insights"] });
      queryClient.invalidateQueries({ queryKey: ["/api/budgets"] });
      setCart({});
    },
    onError: (error: Error) => toast({
      title: "No se pudo completar la compra",
      description: error.message,
      variant: "destructive",
    }),
  });

  if (!user) {
    return null;
  }

  const categories = ["Todos", ...Array.from(new Set(products.map(p => p.category)))];
  const filteredProducts = selectedCategory === "Todos" 
    ? products 
    : products.filter(p => p.category === selectedCategory);

  const cartItemCount = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
  const cartTotal = Object.entries(cart).reduce((total, [productId, quantity]) => {
    const product = products.find(p => p.id === parseInt(productId));
    return total + (product ? parseFloat(product.price) * quantity : 0);
  }, 0);

  const addToCart = (productId: number) => {
    setCart(prev => ({
      ...prev,
      [productId]: (prev[productId] || 0) + 1
    }));
  };

  const handlePurchase = (productId: number) => {
    const quantity = cart[productId] || 1;
    const product = products.find(p => p.id === productId);
    
    if (!product) return;

    const totalCost = parseFloat(product.price) * quantity;
    const userBalance = parseFloat(user.balance);

    if (totalCost > userBalance) {
      toast({
        title: "Saldo Insuficiente",
        description: "No tienes suficiente saldo para esta compra",
        variant: "destructive",
      });
      return;
    }

    if (product.stock < quantity) {
      toast({
        title: "Stock Insuficiente",
        description: "No hay suficiente stock disponible",
        variant: "destructive",
      });
      return;
    }

    purchaseProduct({ productId, quantity });
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20 animate-fade-in">
      {/* Header */}
      <div className="bg-white shadow-sm px-4 py-4 pt-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation("/dashboard")}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <ArrowLeft className="h-5 w-5 text-gray-600" />
            </Button>
            <h2 className="text-xl font-bold text-gray-900">Tienda Escolar</h2>
          </div>
          <div className="relative">
            <ShoppingCart className="h-6 w-6 text-gray-600" />
            {cartItemCount > 0 && (
              <Badge className="absolute -top-2 -right-2 bg-red-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center p-0">
                {cartItemCount}
              </Badge>
            )}
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="px-4 py-4">
        <div className="flex space-x-2 overflow-x-auto pb-2">
          {categories.map((category) => (
            <Button
              key={category}
              onClick={() => setSelectedCategory(category)}
              variant={selectedCategory === category ? "default" : "outline"}
              className={`px-4 py-2 rounded-full whitespace-nowrap font-medium ${
                selectedCategory === category
                  ? "bg-red-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
            >
              {category}
            </Button>
          ))}
        </div>
      </div>

      {/* Products Grid */}
      <div className="px-4 pb-6">
        {filteredProducts.length === 0 ? (
          <Card className="p-8 text-center text-gray-500">
            <p>No hay productos disponibles en esta categoría</p>
          </Card>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {filteredProducts.map((product) => (
              <Card key={product.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                {/* Product image placeholder */}
                <div className="aspect-square bg-gray-100 flex items-center justify-center">
                  {product.imageUrl ? (
                    <img 
                      src={product.imageUrl} 
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center">
                      <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-2">
                        <ShoppingCart className="h-6 w-6 text-gray-400" />
                      </div>
                      <p className="text-xs text-gray-400">Sin imagen</p>
                    </div>
                  )}
                </div>
                <div className="p-3">
                  <h3 className="font-medium text-gray-900 mb-1 line-clamp-1">{product.name}</h3>
                  <p className="text-xs text-gray-600 mb-2 line-clamp-2">{product.description}</p>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-lg font-bold text-red-600">
                      {parseFloat(product.price).toLocaleString()} AS
                    </p>
                    <Badge variant="outline" className="text-xs">
                      Stock: {product.stock}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    {cart[product.id] ? (
                      <div className="flex items-center space-x-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCart(prev => ({
                            ...prev,
                            [product.id]: Math.max(0, (prev[product.id] || 0) - 1)
                          }))}
                          className="h-8 w-8 p-0"
                        >
                          -
                        </Button>
                        <span className="text-sm font-medium">{cart[product.id]}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => addToCart(product.id)}
                          disabled={cart[product.id] >= product.stock}
                          className="h-8 w-8 p-0"
                        >
                          +
                        </Button>
                      </div>
                    ) : (
                      <Button
                        onClick={() => addToCart(product.id)}
                        disabled={product.stock === 0}
                        className="bg-red-600 text-white p-2 rounded-lg hover:bg-red-700 transition-colors"
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    )}
                    {cart[product.id] && (
                      <Button
                        onClick={() => handlePurchase(product.id)}
                        disabled={isPending || isOffline}
                        size="sm"
                        className="bg-green-600 hover:bg-green-700 text-white"
                      >
                        Comprar
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Cart Summary */}
      {cartItemCount > 0 && (
        <div className="fixed bottom-20 left-0 right-0 p-4">
          <div className="max-w-md mx-auto">
            <Card className="bg-white p-4 shadow-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-600">{cartItemCount} producto(s)</p>
                  <p className="text-lg font-bold text-gray-900">
                    Total: {cartTotal.toLocaleString()} AS
                  </p>
                </div>
                <Button
                  onClick={() => checkout()}
                  disabled={isCheckingOut || isOffline}
                  className="bg-red-600 hover:bg-red-700 text-white"
                >
                  {isCheckingOut ? "Procesando…" : isOffline ? "Sin conexión" : "Pagar carrito"}
                </Button>
              </div>
            </Card>
          </div>
        </div>
      )}

      <BottomNav />
    </div>
  );
}
