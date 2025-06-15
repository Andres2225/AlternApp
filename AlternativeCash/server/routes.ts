import type { Express } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import { storage } from "./storage";
import { authenticateToken, requireAdmin } from "./middleware/auth";
import { loginSchema, insertUserSchema, insertTransactionSchema, insertProductSchema, insertPurchaseSchema, insertNewsSchema } from "@shared/schema";

export async function registerRoutes(app: Express): Promise<Server> {
  // Session configuration
  app.use(session({
    secret: process.env.SESSION_SECRET || "alternapp-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
  }));

  // Initialize database
  await storage.initializeDatabase();

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const userData = insertUserSchema.parse(req.body);
      
      // Check if email already exists
      const existingUser = await storage.getUserByEmail(userData.email);
      if (existingUser) {
        return res.status(400).json({ message: "Email already registered" });
      }
      
      const user = await storage.createUser(userData);
      
      // Auto-login after registration
      req.session.userId = user.id;
      
      res.status(201).json({
        id: user.id,
        email: user.email,
        name: user.name,
        enrollmentNumber: user.enrollmentNumber,
        userType: user.userType,
        balance: user.balance,
      });
    } catch (error) {
      console.error("Registration error:", error);
      res.status(400).json({ message: "Registration failed" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { email, password } = loginSchema.parse(req.body);
      
      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      
      if (user.isBlocked) {
        return res.status(401).json({ message: "Account blocked" });
      }
      
      const isValidPassword = await storage.verifyPassword(password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ message: "Invalid credentials" });
      }
      
      req.session.userId = user.id;
      
      res.json({
        id: user.id,
        email: user.email,
        name: user.name,
        enrollmentNumber: user.enrollmentNumber,
        userType: user.userType,
        balance: user.balance,
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(400).json({ message: "Login failed" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ message: "Logged out successfully" });
    });
  });

  app.get("/api/auth/me", authenticateToken, (req, res) => {
    res.json(req.user);
  });

  // User routes
  app.get("/api/users/enrollment/:enrollment", authenticateToken, async (req, res) => {
    try {
      const user = await storage.getUserByEnrollment(req.params.enrollment);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      res.json({
        name: user.name,
        enrollmentNumber: user.enrollmentNumber,
      });
    } catch (error) {
      console.error("Get user by enrollment error:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Transaction routes
  app.post("/api/transactions", authenticateToken, async (req, res) => {
    try {
      const { toEnrollment, amount, concept } = req.body;
      
      const toUser = await storage.getUserByEnrollment(toEnrollment);
      if (!toUser) {
        return res.status(404).json({ message: "Recipient not found" });
      }
      
      if (toUser.id === req.user!.id) {
        return res.status(400).json({ message: "Cannot send money to yourself" });
      }
      
      const fromUser = await storage.getUserById(req.user!.id);
      if (!fromUser) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const userBalance = parseFloat(fromUser.balance);
      const transferAmount = parseFloat(amount);
      
      if (userBalance < transferAmount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }
      
      const transaction = await storage.createTransaction({
        fromUserId: req.user!.id,
        toUserId: toUser.id,
        amount: amount.toString(),
        concept,
      });
      
      res.status(201).json(transaction);
    } catch (error) {
      console.error("Transaction error:", error);
      res.status(500).json({ message: "Transaction failed" });
    }
  });

  app.get("/api/transactions", authenticateToken, async (req, res) => {
    try {
      const transactions = await storage.getUserTransactions(req.user!.id);
      
      // Enrich transactions with user info
      const enrichedTransactions = await Promise.all(
        transactions.map(async (transaction) => {
          const fromUser = await storage.getUserById(transaction.fromUserId);
          const toUser = await storage.getUserById(transaction.toUserId);
          
          return {
            ...transaction,
            fromUser: fromUser ? {
              name: fromUser.name,
              enrollmentNumber: fromUser.enrollmentNumber,
            } : null,
            toUser: toUser ? {
              name: toUser.name,
              enrollmentNumber: toUser.enrollmentNumber,
            } : null,
          };
        })
      );
      
      res.json(enrichedTransactions);
    } catch (error) {
      console.error("Get transactions error:", error);
      res.status(500).json({ message: "Failed to get transactions" });
    }
  });

  // Product routes
  app.get("/api/products", authenticateToken, async (req, res) => {
    try {
      const products = await storage.getAllProducts();
      res.json(products);
    } catch (error) {
      console.error("Get products error:", error);
      res.status(500).json({ message: "Failed to get products" });
    }
  });

  // Purchase routes
  app.post("/api/purchases", authenticateToken, async (req, res) => {
    try {
      const { productId, quantity } = req.body;
      
      const product = await storage.getProductById(productId);
      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }
      
      if (product.stock < quantity) {
        return res.status(400).json({ message: "Insufficient stock" });
      }
      
      const user = await storage.getUserById(req.user!.id);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const totalAmount = parseFloat(product.price) * quantity;
      const userBalance = parseFloat(user.balance);
      
      if (userBalance < totalAmount) {
        return res.status(400).json({ message: "Insufficient balance" });
      }
      
      const purchase = await storage.createPurchase({
        userId: req.user!.id,
        productId,
        quantity,
        totalAmount: totalAmount.toString(),
      });
      
      res.status(201).json(purchase);
    } catch (error) {
      console.error("Purchase error:", error);
      res.status(500).json({ message: "Purchase failed" });
    }
  });

  app.get("/api/purchases", authenticateToken, async (req, res) => {
    try {
      const purchases = await storage.getUserPurchases(req.user!.id);
      
      // Enrich purchases with product info
      const enrichedPurchases = await Promise.all(
        purchases.map(async (purchase) => {
          const product = await storage.getProductById(purchase.productId);
          return {
            ...purchase,
            product: product ? {
              name: product.name,
              description: product.description,
            } : null,
          };
        })
      );
      
      res.json(enrichedPurchases);
    } catch (error) {
      console.error("Get purchases error:", error);
      res.status(500).json({ message: "Failed to get purchases" });
    }
  });

  // News routes
  app.get("/api/news", authenticateToken, async (req, res) => {
    try {
      const newsItems = await storage.getAllNews();
      
      // Enrich news with author info
      const enrichedNews = await Promise.all(
        newsItems.map(async (newsItem) => {
          const author = await storage.getUserById(newsItem.authorId);
          return {
            ...newsItem,
            author: author ? {
              name: author.name,
            } : null,
          };
        })
      );
      
      res.json(enrichedNews);
    } catch (error) {
      console.error("Get news error:", error);
      res.status(500).json({ message: "Failed to get news" });
    }
  });

  // System config routes
  app.get("/api/config/:key", authenticateToken, async (req, res) => {
    try {
      const value = await storage.getConfig(req.params.key);
      res.json({ key: req.params.key, value });
    } catch (error) {
      console.error("Get config error:", error);
      res.status(500).json({ message: "Failed to get config" });
    }
  });

  // Admin routes
  app.get("/api/admin/users", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users.map(user => ({
        id: user.id,
        email: user.email,
        name: user.name,
        enrollmentNumber: user.enrollmentNumber,
        userType: user.userType,
        balance: user.balance,
        isBlocked: user.isBlocked,
        createdAt: user.createdAt,
      })));
    } catch (error) {
      console.error("Get all users error:", error);
      res.status(500).json({ message: "Failed to get users" });
    }
  });

  app.put("/api/admin/users/:id/block", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { blocked } = req.body;
      await storage.blockUser(parseInt(req.params.id), blocked);
      res.json({ message: "User status updated" });
    } catch (error) {
      console.error("Block user error:", error);
      res.status(500).json({ message: "Failed to update user status" });
    }
  });

  app.get("/api/admin/transactions", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const transactions = await storage.getAllTransactions();
      
      const enrichedTransactions = await Promise.all(
        transactions.map(async (transaction) => {
          const fromUser = await storage.getUserById(transaction.fromUserId);
          const toUser = await storage.getUserById(transaction.toUserId);
          
          return {
            ...transaction,
            fromUser: fromUser ? {
              name: fromUser.name,
              enrollmentNumber: fromUser.enrollmentNumber,
            } : null,
            toUser: toUser ? {
              name: toUser.name,
              enrollmentNumber: toUser.enrollmentNumber,
            } : null,
          };
        })
      );
      
      res.json(enrichedTransactions);
    } catch (error) {
      console.error("Get all transactions error:", error);
      res.status(500).json({ message: "Failed to get transactions" });
    }
  });

  app.post("/api/admin/products", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const productData = insertProductSchema.parse(req.body);
      const product = await storage.createProduct(productData);
      res.status(201).json(product);
    } catch (error) {
      console.error("Create product error:", error);
      res.status(500).json({ message: "Failed to create product" });
    }
  });

  app.put("/api/admin/products/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const productData = insertProductSchema.partial().parse(req.body);
      await storage.updateProduct(parseInt(req.params.id), productData);
      res.json({ message: "Product updated" });
    } catch (error) {
      console.error("Update product error:", error);
      res.status(500).json({ message: "Failed to update product" });
    }
  });

  app.delete("/api/admin/products/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      await storage.deleteProduct(parseInt(req.params.id));
      res.json({ message: "Product deleted" });
    } catch (error) {
      console.error("Delete product error:", error);
      res.status(500).json({ message: "Failed to delete product" });
    }
  });

  app.post("/api/admin/news", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const newsData = insertNewsSchema.parse({
        ...req.body,
        authorId: req.user!.id,
      });
      const news = await storage.createNews(newsData);
      res.status(201).json(news);
    } catch (error) {
      console.error("Create news error:", error);
      res.status(500).json({ message: "Failed to create news" });
    }
  });

  app.put("/api/admin/news/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const newsData = insertNewsSchema.omit({ authorId: true }).partial().parse(req.body);
      await storage.updateNews(parseInt(req.params.id), newsData);
      res.json({ message: "News updated" });
    } catch (error) {
      console.error("Update news error:", error);
      res.status(500).json({ message: "Failed to update news" });
    }
  });

  app.delete("/api/admin/news/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      await storage.deleteNews(parseInt(req.params.id));
      res.json({ message: "News deleted" });
    } catch (error) {
      console.error("Delete news error:", error);
      res.status(500).json({ message: "Failed to delete news" });
    }
  });

  app.put("/api/admin/config", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const { key, value } = req.body;
      await storage.setConfig(key, value);
      res.json({ message: "Configuration updated" });
    } catch (error) {
      console.error("Update config error:", error);
      res.status(500).json({ message: "Failed to update configuration" });
    }
  });

  app.get("/api/admin/stats", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const totalUsers = await storage.getTotalUsers();
      const totalAS = await storage.getTotalASInCirculation();
      
      res.json({
        totalUsers,
        totalAS,
      });
    } catch (error) {
      console.error("Get stats error:", error);
      res.status(500).json({ message: "Failed to get statistics" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
