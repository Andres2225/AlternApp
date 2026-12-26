import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import BottomNav from "@/components/bottom-nav";
import { spendingCategories } from "@shared/finance";
import { 
  Users, 
  TrendingUp, 
  Settings, 
  Plus, 
  Edit, 
  Trash2, 
  Crown,
  Lock,
  Unlock,
  FileSpreadsheet,
  Calculator,
  Newspaper,
  Store,
  ArrowLeft,
  ScrollText
} from "lucide-react";

interface AdminStats {
  totalUsers: number;
  totalAS: string;
}

interface AdminUser {
  id: number;
  name: string;
  email: string;
  enrollmentNumber: string;
  userType: "student" | "teacher" | "admin";
  balance: string;
  isBlocked: boolean;
}

interface AdminTransaction {
  id: number;
  amount: string;
  createdAt: string;
  fromUser?: { name: string; enrollmentNumber: string } | null;
  toUser?: { name: string; enrollmentNumber: string } | null;
}

interface AdminProduct {
  id: number;
  name: string;
  description: string | null;
  price: string;
  stock: number;
  category: string;
  imageUrl: string | null;
}

interface AdminNews {
  id: number;
  title: string;
  content: string;
  createdAt: string;
}

interface AdminAuditEvent {
  id: number;
  action: string;
  entityType: string;
  entityId: number | null;
  createdAt: string;
}

export default function AdminPage() {
  const [, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [selectedTab, setSelectedTab] = useState("overview");
  const [showProductDialog, setShowProductDialog] = useState(false);
  const [showNewsDialog, setShowNewsDialog] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [editingNews, setEditingNews] = useState<any>(null);

  // Form states
  const [productForm, setProductForm] = useState({
    name: "",
    description: "",
    price: "",
    stock: "",
    category: "",
    imageUrl: ""
  });

  const [newsForm, setNewsForm] = useState({
    title: "",
    content: ""
  });

  const [exchangeRate, setExchangeRate] = useState("");
  const [creditAmounts, setCreditAmounts] = useState<Record<number, string>>({});
  const [creditReasons, setCreditReasons] = useState<Record<number, string>>({});

  // Queries
  const { data: stats } = useQuery<AdminStats>({
    queryKey: ["/api/admin/stats"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: allUsers = [] } = useQuery<AdminUser[]>({
    queryKey: ["/api/admin/users"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: allTransactions = [] } = useQuery<AdminTransaction[]>({
    queryKey: ["/api/admin/transactions"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: products = [] } = useQuery<AdminProduct[]>({
    queryKey: ["/api/products"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: news = [] } = useQuery<AdminNews[]>({
    queryKey: ["/api/news"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: currentExchangeRate } = useQuery<{ key: string; value: string }>({
    queryKey: ["/api/config/exchange_rate"],
    enabled: !!user && user.userType === "admin",
  });

  const { data: auditEvents = [] } = useQuery<AdminAuditEvent[]>({
    queryKey: ["/api/admin/audit"],
    enabled: !!user && user.userType === "admin" && selectedTab === "audit",
  });

  // Mutations
  const { mutate: blockUser } = useMutation({
    mutationFn: async ({ userId, blocked }: { userId: number; blocked: boolean }) => {
      await apiRequest("PUT", `/api/admin/users/${userId}/block`, { blocked });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      toast({ title: "Éxito", description: "Estado del usuario actualizado" });
    },
  });

  const { mutate: changeUserRole } = useMutation({
    mutationFn: async ({ userId, userType }: { userId: number; userType: "student" | "teacher" | "admin" }) => {
      await apiRequest("PUT", `/api/admin/users/${userId}/role`, { userType });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/audit"] });
      toast({ title: "Éxito", description: "Rol del usuario actualizado" });
    },
    onError: (error: Error) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  const { mutate: creditUser, isPending: isCrediting } = useMutation({
    mutationFn: async ({ userId, amount, reason }: { userId: number; amount: string; reason: string }) => {
      await apiRequest("POST", `/api/admin/users/${userId}/credits`, { amount, reason });
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/users"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/stats"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/audit"] });
      setCreditAmounts((values) => ({ ...values, [variables.userId]: "" }));
      setCreditReasons((values) => ({ ...values, [variables.userId]: "" }));
      toast({ title: "Saldo abonado", description: "La asignación quedó registrada en auditoría." });
    },
    onError: (error: Error) => toast({ title: "Error", description: error.message, variant: "destructive" }),
  });

  const { mutate: createProduct } = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest("POST", "/api/admin/products", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      setShowProductDialog(false);
      setProductForm({ name: "", description: "", price: "", stock: "", category: "", imageUrl: "" });
      toast({ title: "Éxito", description: "Producto creado" });
    },
  });

  const { mutate: updateProduct } = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      await apiRequest("PUT", `/api/admin/products/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      setShowProductDialog(false);
      setEditingProduct(null);
      setProductForm({ name: "", description: "", price: "", stock: "", category: "", imageUrl: "" });
      toast({ title: "Éxito", description: "Producto actualizado" });
    },
  });

  const { mutate: deleteProduct } = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/products/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/products"] });
      toast({ title: "Éxito", description: "Producto eliminado" });
    },
  });

  const { mutate: createNews } = useMutation({
    mutationFn: async (data: any) => {
      await apiRequest("POST", "/api/admin/news", data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/news"] });
      setShowNewsDialog(false);
      setNewsForm({ title: "", content: "" });
      toast({ title: "Éxito", description: "Noticia creada" });
    },
  });

  const { mutate: updateNews } = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: any }) => {
      await apiRequest("PUT", `/api/admin/news/${id}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/news"] });
      setShowNewsDialog(false);
      setEditingNews(null);
      setNewsForm({ title: "", content: "" });
      toast({ title: "Éxito", description: "Noticia actualizada" });
    },
  });

  const { mutate: deleteNews } = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/news/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/news"] });
      toast({ title: "Éxito", description: "Noticia eliminada" });
    },
  });

  const { mutate: updateExchangeRate } = useMutation({
    mutationFn: async (rate: string) => {
      await apiRequest("PUT", "/api/admin/config", { key: "exchange_rate", value: rate });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/config/exchange_rate"] });
      toast({ title: "Éxito", description: "Tasa de cambio actualizada" });
    },
  });

  if (!user || user.userType !== "admin") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="p-8 text-center">
          <Crown className="h-12 w-12 mx-auto mb-4 text-gray-400" />
          <p className="text-lg font-medium mb-2">Acceso Denegado</p>
          <p className="text-gray-600 mb-4">Necesitas permisos de administrador</p>
          <Button onClick={() => setLocation("/dashboard")}>
            Volver al Inicio
          </Button>
        </Card>
      </div>
    );
  }

  const handleEditProduct = (product: any) => {
    setEditingProduct(product);
    setProductForm({
      name: product.name,
      description: product.description,
      price: product.price,
      stock: product.stock.toString(),
      category: product.category,
      imageUrl: product.imageUrl || ""
    });
    setShowProductDialog(true);
  };

  const handleEditNews = (article: any) => {
    setEditingNews(article);
    setNewsForm({
      title: article.title,
      content: article.content
    });
    setShowNewsDialog(true);
  };

  const handleProductSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data = {
      ...productForm,
      price: parseFloat(productForm.price),
      stock: parseInt(productForm.stock)
    };

    if (editingProduct) {
      updateProduct({ id: editingProduct.id, data });
    } else {
      createProduct(data);
    }
  };

  const handleNewsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingNews) {
      updateNews({ id: editingNews.id, data: newsForm });
    } else {
      createNews(newsForm);
    }
  };

  const renderOverview = () => (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Usuarios</p>
              <p className="text-2xl font-bold text-gray-900">
                {stats?.totalUsers || 0}
              </p>
            </div>
            <Users className="h-8 w-8 text-blue-600" />
          </div>
        </Card>
        
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">AS en Circulación</p>
              <p className="text-2xl font-bold text-gray-900">
                {parseFloat(stats?.totalAS || "0").toLocaleString()}
              </p>
            </div>
            <TrendingUp className="h-8 w-8 text-red-600" />
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <div className="space-y-4">
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900">Gestión de Usuarios</h3>
          </div>
          <div className="p-4 space-y-3">
            <Button
              onClick={() => setSelectedTab("users")}
              variant="ghost"
              className="w-full justify-between p-3 hover:bg-gray-50 rounded-lg"
            >
              <div className="flex items-center space-x-3">
                <Users className="h-5 w-5 text-blue-600" />
                <span className="font-medium text-gray-900">Ver Todos los Usuarios</span>
              </div>
              <span className="text-gray-400">→</span>
            </Button>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="p-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-900">Configuración</h3>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between p-3 hover:bg-gray-50 rounded-lg">
              <div className="flex items-center space-x-3">
                <Calculator className="h-5 w-5 text-purple-600" />
                <span className="font-medium text-gray-900">Tasa de Cambio</span>
              </div>
              <div className="flex items-center space-x-2">
                <Input
                  type="number"
                  value={exchangeRate || currentExchangeRate?.value || "300"}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  onBlur={() => {
                    if (exchangeRate) {
                      updateExchangeRate(exchangeRate);
                      setExchangeRate("");
                    }
                  }}
                  className="w-20 text-right"
                  placeholder="300"
                />
                <span className="text-sm text-gray-600">COP</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );

  const renderUsers = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Usuarios Registrados</h3>
        <Badge variant="outline">{allUsers.length} usuarios</Badge>
      </div>
      
      <div className="space-y-3">
        {allUsers.map((account) => (
          <Card key={account.id} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-1">
                  <p className="font-medium text-gray-900">{account.name}</p>
                  <Badge variant={account.userType === "admin" ? "default" : "secondary"}>
                    {account.userType}
                  </Badge>
                  {account.isBlocked && (
                    <Badge variant="destructive">Bloqueado</Badge>
                  )}
                </div>
                <p className="text-sm text-gray-600">{account.email}</p>
                <p className="text-sm text-gray-500">{account.enrollmentNumber}</p>
                <p className="text-sm font-medium text-red-600">
                  Saldo: {parseFloat(account.balance).toLocaleString()} AS
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label={`Rol de ${account.name}`}
                  value={account.userType}
                  disabled={account.id === user.id}
                  onChange={(event) => changeUserRole({
                    userId: account.id,
                    userType: event.target.value as "student" | "teacher" | "admin",
                  })}
                  className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                >
                  <option value="student">Estudiante</option>
                  <option value="teacher">Docente</option>
                  <option value="admin">Administrador</option>
                </select>
                <Button
                  size="sm"
                  variant={account.isBlocked ? "default" : "destructive"}
                  onClick={() => blockUser({ userId: account.id, blocked: !account.isBlocked })}
                  disabled={account.id === user.id}
                  aria-label={account.isBlocked ? `Desbloquear ${account.name}` : `Bloquear ${account.name}`}
                >
                  {account.isBlocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <form
              className="mt-4 grid gap-2 sm:grid-cols-[1fr_2fr_auto]"
              onSubmit={(event) => {
                event.preventDefault();
                creditUser({
                  userId: account.id,
                  amount: creditAmounts[account.id] || "",
                  reason: creditReasons[account.id] || "",
                });
              }}
            >
              <Input
                type="number"
                aria-label={`Monto a abonar a ${account.name}`}
                min="0.01"
                step="0.01"
                value={creditAmounts[account.id] || ""}
                onChange={(event) => setCreditAmounts((values) => ({ ...values, [account.id]: event.target.value }))}
                placeholder="Monto AS"
                required
              />
              <Input
                aria-label={`Motivo del abono a ${account.name}`}
                maxLength={140}
                value={creditReasons[account.id] || ""}
                onChange={(event) => setCreditReasons((values) => ({ ...values, [account.id]: event.target.value }))}
                placeholder="Motivo del abono"
                required
              />
              <Button type="submit" size="sm" disabled={isCrediting || account.isBlocked || account.id === user.id}>
                Abonar saldo
              </Button>
            </form>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderProducts = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Gestión de Productos</h3>
        <Button onClick={() => setShowProductDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Agregar Producto
        </Button>
      </div>
      
      <div className="grid grid-cols-1 gap-4">
        {products.map((product) => (
          <Card key={product.id} className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <h4 className="font-medium text-gray-900">{product.name}</h4>
                <p className="text-sm text-gray-600">{product.description}</p>
                <div className="flex items-center space-x-4 mt-2">
                  <Badge variant="outline">{product.category}</Badge>
                  <span className="text-sm font-medium text-red-600">
                    {parseFloat(product.price).toLocaleString()} AS
                  </span>
                  <span className="text-sm text-gray-500">
                    Stock: {product.stock}
                  </span>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleEditProduct(product)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => deleteProduct(product.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderNews = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Gestión de Noticias</h3>
        <Button onClick={() => setShowNewsDialog(true)}>
          <Plus className="h-4 w-4 mr-2" />
          Agregar Noticia
        </Button>
      </div>
      
      <div className="space-y-3">
        {news.map((article) => (
          <Card key={article.id} className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <h4 className="font-medium text-gray-900">{article.title}</h4>
                <p className="text-sm text-gray-600 mt-1 line-clamp-2">{article.content}</p>
                <p className="text-xs text-gray-400 mt-2">
                  {new Date(article.createdAt).toLocaleDateString('es-CO')}
                </p>
              </div>
              <div className="flex items-center space-x-2 ml-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleEditNews(article)}
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => deleteNews(article.id)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  const renderAudit = () => (
    <div className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-gray-900">Registro de actividad</h3>
        <p className="text-sm text-gray-500">Últimas acciones financieras y administrativas.</p>
      </div>
      {auditEvents.length ? auditEvents.map((event: any) => (
        <Card key={event.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="flex items-start gap-3">
            <ScrollText className="mt-0.5 h-5 w-5 text-gray-500" />
            <div>
              <p className="font-medium text-gray-900">{event.action}</p>
              <p className="text-sm text-gray-500">{event.entityType}{event.entityId ? ` · #${event.entityId}` : ""}</p>
            </div>
          </div>
          <time className="text-xs text-gray-500">
            {new Date(event.createdAt).toLocaleString("es-CO")}
          </time>
        </Card>
      )) : <Card className="p-6 text-center text-sm text-gray-500">Aún no hay acciones registradas.</Card>}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 pb-20 animate-fade-in">
      {/* Admin Header */}
      <div className="bg-black text-white px-4 py-4 pt-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLocation("/dashboard")}
              className="mr-2 p-2 hover:bg-gray-800 rounded-lg text-white"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="w-10 h-10 bg-red-600 rounded-full flex items-center justify-center">
              <Crown className="h-5 w-5 text-white" />
            </div>
            <div>
              <p className="text-sm opacity-75">Panel Administrativo</p>
              <p className="font-semibold">{user.name}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="p-2 hover:bg-gray-800 rounded-lg text-white"
          >
            <Settings className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white shadow-sm px-4 py-2">
        <div className="flex space-x-1 overflow-x-auto">
          {[
            { id: "overview", label: "Resumen", icon: TrendingUp },
            { id: "users", label: "Usuarios", icon: Users },
            { id: "products", label: "Productos", icon: Store },
            { id: "news", label: "Noticias", icon: Newspaper },
            { id: "audit", label: "Auditoría", icon: ScrollText },
          ].map((tab) => (
            <Button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id)}
              variant={selectedTab === tab.id ? "default" : "ghost"}
              size="sm"
              className={`flex items-center space-x-2 whitespace-nowrap ${
                selectedTab === tab.id
                  ? "bg-red-600 text-white"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              <tab.icon className="h-4 w-4" />
              <span>{tab.label}</span>
            </Button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {selectedTab === "overview" && renderOverview()}
        {selectedTab === "users" && renderUsers()}
        {selectedTab === "products" && renderProducts()}
        {selectedTab === "news" && renderNews()}
        {selectedTab === "audit" && renderAudit()}
      </div>

      {/* Product Dialog */}
      <Dialog open={showProductDialog} onOpenChange={setShowProductDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingProduct ? "Editar Producto" : "Agregar Producto"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleProductSubmit} className="space-y-4">
            <div>
              <Label>Nombre</Label>
              <Input
                value={productForm.name}
                onChange={(e) => setProductForm(prev => ({ ...prev, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label>Descripción</Label>
              <Textarea
                value={productForm.description}
                onChange={(e) => setProductForm(prev => ({ ...prev, description: e.target.value }))}
              />
            </div>
            <div>
              <Label>Precio (AS)</Label>
              <Input
                type="number"
                value={productForm.price}
                onChange={(e) => setProductForm(prev => ({ ...prev, price: e.target.value }))}
                required
                min="0"
                step="0.01"
              />
            </div>
            <div>
              <Label>Stock</Label>
              <Input
                type="number"
                value={productForm.stock}
                onChange={(e) => setProductForm(prev => ({ ...prev, stock: e.target.value }))}
                required
                min="0"
              />
            </div>
            <div>
              <Label>Categoría</Label>
              <select
                aria-label="Categoría del producto"
                value={productForm.category}
                onChange={(e) => setProductForm(prev => ({ ...prev, category: e.target.value }))}
                required
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Selecciona una categoría</option>
                {spendingCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </div>
            <div>
              <Label>URL de Imagen (Opcional)</Label>
              <Input
                type="url"
                value={productForm.imageUrl}
                onChange={(e) => setProductForm(prev => ({ ...prev, imageUrl: e.target.value }))}
              />
            </div>
            <div className="flex space-x-2">
              <Button type="submit" className="flex-1">
                {editingProduct ? "Actualizar" : "Crear"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowProductDialog(false);
                  setEditingProduct(null);
                  setProductForm({ name: "", description: "", price: "", stock: "", category: "", imageUrl: "" });
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* News Dialog */}
      <Dialog open={showNewsDialog} onOpenChange={setShowNewsDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingNews ? "Editar Noticia" : "Agregar Noticia"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleNewsSubmit} className="space-y-4">
            <div>
              <Label>Título</Label>
              <Input
                value={newsForm.title}
                onChange={(e) => setNewsForm(prev => ({ ...prev, title: e.target.value }))}
                required
              />
            </div>
            <div>
              <Label>Contenido</Label>
              <Textarea
                value={newsForm.content}
                onChange={(e) => setNewsForm(prev => ({ ...prev, content: e.target.value }))}
                required
                rows={4}
              />
            </div>
            <div className="flex space-x-2">
              <Button type="submit" className="flex-1">
                {editingNews ? "Actualizar" : "Crear"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowNewsDialog(false);
                  setEditingNews(null);
                  setNewsForm({ title: "", content: "" });
                }}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <BottomNav />
    </div>
  );
}
