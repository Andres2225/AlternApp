import type { Express, Request } from "express";
import { createServer, type Server } from "http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { storage } from "./storage";
import { authenticateToken, requireAdmin } from "./middleware/auth";
import { loginSchema, registerSchema, userRoleSchema, adminCreditRequestSchema, insertProductSchema, insertNewsSchema, amountSchema, transferRequestSchema, budgetRequestSchema, savingsGoalRequestSchema, purchaseRequestSchema, checkoutRequestSchema } from "@shared/schema";

async function establishSession(req: Request, userId: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    req.session.regenerate((error) => {
      if (error) return reject(error);
      req.session.userId = userId;
      req.session.save((saveError) => saveError ? reject(saveError) : resolve());
    });
  });
}

export async function registerRoutes(app: Express): Promise<Server> {
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    throw new Error("SESSION_SECRET is required");
  }
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required for persistent sessions");
  }
  const PostgreSqlStore = connectPgSimple(session);
  const sessionStore = new PostgreSqlStore({
    conString: process.env.DATABASE_URL,
    createTableIfMissing: true,
  });

  app.use(session({
    secret: sessionSecret,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000
    }
  }));

  // Initialize database
  await storage.initializeDatabase();

  // Auth routes
  app.post("/api/auth/register", async (req, res) => {
    try {
      const userData = registerSchema.parse(req.body);
      
      const existingUser = await storage.getUserByEmail(userData.email);
      if (existingUser) {
        return res.status(400).json({ message: "Email already registered" });
      }
      
      const user = await storage.createUser({ ...userData, userType: "student" });
      await establishSession(req, user.id);
      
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
      const { email: submittedEmail, password } = loginSchema.parse(req.body);
      const email = submittedEmail.trim().toLowerCase();
      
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
      
      await establishSession(req, user.id);
      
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
    const parsed = transferRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid transfer details" });
    }

    try {
      const { toEnrollment, amount, category, concept } = parsed.data;
      
      const toUser = await storage.getUserByEnrollment(toEnrollment);
      if (!toUser || toUser.isBlocked) {
        return res.status(404).json({ message: "Recipient not found" });
      }
      
      if (toUser.id === req.user!.id) {
        return res.status(400).json({ message: "Cannot send money to yourself" });
      }
      
      const fromUser = await storage.getUserById(req.user!.id);
      if (!fromUser || fromUser.isBlocked) {
        return res.status(404).json({ message: "User not found" });
      }
      
      const transaction = await storage.createTransaction({
        fromUserId: req.user!.id,
        toUserId: toUser.id,
        amount,
        category,
        concept,
      });
      
      res.status(201).json(transaction);
    } catch (error) {
      if (error instanceof Error && error.message === "INSUFFICIENT_BALANCE_OR_BLOCKED") {
        return res.status(400).json({ message: "Insufficient balance" });
      }
      if (error instanceof Error && error.message === "RECIPIENT_UNAVAILABLE") {
        return res.status(404).json({ message: "Recipient not found" });
      }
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

  app.get("/api/insights", authenticateToken, async (req, res) => {
    try {
      res.json(await storage.getSpendingOverview(req.user!.id));
    } catch (error) {
      console.error("Get spending overview error:", error);
      res.status(500).json({ message: "Failed to get spending overview" });
    }
  });

  app.get("/api/budgets", authenticateToken, async (req, res) => {
    try {
      const [userBudgets, overview] = await Promise.all([
        storage.getBudgets(req.user!.id),
        storage.getSpendingOverview(req.user!.id),
      ]);
      const spendingByCategory = new Map(overview.categories.map(({ category, spent }) => [category, spent]));
      res.json(userBudgets.map((budget) => ({
        ...budget,
        spent: spendingByCategory.get(budget.category) || "0.00",
      })));
    } catch (error) {
      console.error("Get budgets error:", error);
      res.status(500).json({ message: "Failed to get budgets" });
    }
  });

  app.post("/api/budgets", authenticateToken, async (req, res) => {
    const parsed = budgetRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid budget details" });
    try {
      const savedBudget = await storage.saveBudget(req.user!.id, parsed.data);
      res.status(201).json(savedBudget);
    } catch (error) {
      console.error("Save budget error:", error);
      res.status(500).json({ message: "Failed to save budget" });
    }
  });

  app.delete("/api/budgets/:id", authenticateToken, async (req, res) => {
    const budgetId = Number(req.params.id);
    if (!Number.isSafeInteger(budgetId) || budgetId < 1) {
      return res.status(400).json({ message: "Invalid budget" });
    }
    try {
      await storage.deleteBudget(req.user!.id, budgetId);
      res.status(204).end();
    } catch (error) {
      console.error("Delete budget error:", error);
      res.status(500).json({ message: "Failed to delete budget" });
    }
  });

  app.get("/api/goals", authenticateToken, async (req, res) => {
    try {
      res.json(await storage.getSavingsGoals(req.user!.id));
    } catch (error) {
      console.error("Get savings goals error:", error);
      res.status(500).json({ message: "Failed to get savings goals" });
    }
  });

  app.post("/api/goals", authenticateToken, async (req, res) => {
    const parsed = savingsGoalRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid savings goal details" });
    try {
      const goal = await storage.createSavingsGoal(req.user!.id, {
        ...parsed.data,
        targetDate: parsed.data.targetDate ? new Date(parsed.data.targetDate) : null,
      });
      res.status(201).json(goal);
    } catch (error) {
      console.error("Create savings goal error:", error);
      res.status(500).json({ message: "Failed to create savings goal" });
    }
  });

  app.post("/api/goals/:id/:direction", authenticateToken, async (req, res) => {
    const goalId = Number(req.params.id);
    const direction = req.params.direction;
    const parsed = amountSchema.safeParse(req.body?.amount);
    if (!Number.isSafeInteger(goalId) || goalId < 1 || (direction !== "deposit" && direction !== "withdrawal") || !parsed.success) {
      return res.status(400).json({ message: "Invalid savings goal transaction" });
    }
    try {
      await storage.updateSavingsGoalBalance(req.user!.id, goalId, parsed.data, direction);
      res.json({ message: direction === "deposit" ? "Savings added" : "Savings withdrawn" });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "GOAL_NOT_FOUND") return res.status(404).json({ message: "Savings goal not found" });
        if (error.message === "INSUFFICIENT_BALANCE_OR_BLOCKED") return res.status(400).json({ message: "Insufficient balance" });
        if (error.message === "INSUFFICIENT_GOAL_BALANCE") return res.status(400).json({ message: "Insufficient goal balance" });
        if (error.message === "GOAL_TARGET_EXCEEDED") return res.status(400).json({ message: "Contribution exceeds the goal target" });
        if (error.message === "USER_UNAVAILABLE") return res.status(401).json({ message: "User unavailable" });
      }
      console.error("Update savings goal error:", error);
      res.status(500).json({ message: "Failed to update savings goal" });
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
    const parsed = purchaseRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: "Invalid purchase details" });
    }

    try {
      const purchase = await storage.createPurchase({
        userId: req.user!.id,
        ...parsed.data,
      });
      
      res.status(201).json(purchase);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "PRODUCT_UNAVAILABLE") return res.status(404).json({ message: "Product not found" });
        if (error.message === "INSUFFICIENT_STOCK") return res.status(400).json({ message: "Insufficient stock" });
        if (error.message === "INSUFFICIENT_BALANCE") return res.status(400).json({ message: "Insufficient balance" });
        if (error.message === "USER_UNAVAILABLE") return res.status(401).json({ message: "User unavailable" });
      }
      console.error("Purchase error:", error);
      res.status(500).json({ message: "Purchase failed" });
    }
  });

  app.post("/api/checkout", authenticateToken, async (req, res) => {
    const parsed = checkoutRequestSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid cart details" });
    try {
      const purchases = await storage.createCheckout(req.user!.id, parsed.data.items);
      res.status(201).json(purchases);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "PRODUCT_UNAVAILABLE") return res.status(404).json({ message: "A product is no longer available" });
        if (error.message === "INSUFFICIENT_STOCK") return res.status(400).json({ message: "Insufficient stock for an item in your cart" });
        if (error.message === "INSUFFICIENT_BALANCE") return res.status(400).json({ message: "Insufficient balance" });
        if (error.message === "USER_UNAVAILABLE") return res.status(401).json({ message: "User unavailable" });
      }
      console.error("Checkout error:", error);
      res.status(500).json({ message: "Checkout failed" });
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
      const userId = Number(req.params.id);
      if (typeof blocked !== "boolean" || !Number.isSafeInteger(userId) || userId < 1) {
        return res.status(400).json({ message: "Invalid user status" });
      }
      await storage.blockUser(req.user!.id, userId, blocked);
      res.json({ message: "User status updated" });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "USER_NOT_FOUND") return res.status(404).json({ message: "User not found" });
        if (error.message === "CANNOT_BLOCK_SELF") return res.status(400).json({ message: "You cannot block your own account" });
        if (error.message === "LAST_ACTIVE_ADMIN") return res.status(400).json({ message: "At least one active administrator must remain" });
      }
      console.error("Block user error:", error);
      res.status(500).json({ message: "Failed to update user status" });
    }
  });

  app.put("/api/admin/users/:id/role", authenticateToken, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const parsedRole = userRoleSchema.safeParse(req.body?.userType);
    if (!Number.isSafeInteger(userId) || userId < 1 || !parsedRole.success) {
      return res.status(400).json({ message: "Invalid user role" });
    }
    try {
      await storage.changeUserRole(req.user!.id, userId, parsedRole.data);
      res.json({ message: "User role updated" });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "USER_NOT_FOUND") return res.status(404).json({ message: "User not found" });
        if (error.message === "CANNOT_DEMOTE_SELF") return res.status(400).json({ message: "You cannot remove your own administrator role" });
        if (error.message === "LAST_ACTIVE_ADMIN") return res.status(400).json({ message: "At least one active administrator must remain" });
      }
      console.error("Change user role error:", error);
      res.status(500).json({ message: "Failed to update user role" });
    }
  });

  app.post("/api/admin/users/:id/credits", authenticateToken, requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const parsed = adminCreditRequestSchema.safeParse(req.body);
    if (!Number.isSafeInteger(userId) || userId < 1 || !parsed.success) {
      return res.status(400).json({ message: "Invalid wallet credit" });
    }
    try {
      await storage.creditWallet(req.user!.id, userId, parsed.data.amount, parsed.data.reason);
      res.status(201).json({ message: "Wallet credited" });
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === "CANNOT_CREDIT_SELF") return res.status(400).json({ message: "You cannot credit your own account" });
        if (error.message === "USER_UNAVAILABLE") return res.status(404).json({ message: "User not found or blocked" });
      }
      console.error("Wallet credit error:", error);
      res.status(500).json({ message: "Failed to credit wallet" });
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

  app.get("/api/admin/audit", authenticateToken, requireAdmin, async (_req, res) => {
    try {
      res.json(await storage.getRecentAuditEvents());
    } catch (error) {
      console.error("Get audit events error:", error);
      res.status(500).json({ message: "Failed to get audit events" });
    }
  });

  app.post("/api/admin/products", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const productData = insertProductSchema.parse(req.body);
      const product = await storage.createProduct(productData);
      await storage.createAuditEvent(req.user!.id, "admin.product.created", "product", product.id);
      res.status(201).json(product);
    } catch (error) {
      console.error("Create product error:", error);
      res.status(500).json({ message: "Failed to create product" });
    }
  });

  app.put("/api/admin/products/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const productData = insertProductSchema.partial().parse(req.body);
      const productId = Number(req.params.id);
      if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ message: "Invalid product" });
      await storage.updateProduct(productId, productData);
      await storage.createAuditEvent(req.user!.id, "admin.product.updated", "product", productId);
      res.json({ message: "Product updated" });
    } catch (error) {
      console.error("Update product error:", error);
      res.status(500).json({ message: "Failed to update product" });
    }
  });

  app.delete("/api/admin/products/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const productId = Number(req.params.id);
      if (!Number.isSafeInteger(productId) || productId < 1) return res.status(400).json({ message: "Invalid product" });
      await storage.deleteProduct(productId);
      await storage.createAuditEvent(req.user!.id, "admin.product.deactivated", "product", productId);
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
      await storage.createAuditEvent(req.user!.id, "admin.news.created", "news", news.id);
      res.status(201).json(news);
    } catch (error) {
      console.error("Create news error:", error);
      res.status(500).json({ message: "Failed to create news" });
    }
  });

  app.put("/api/admin/news/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const newsData = insertNewsSchema.omit({ authorId: true }).partial().parse(req.body);
      const newsId = Number(req.params.id);
      if (!Number.isSafeInteger(newsId) || newsId < 1) return res.status(400).json({ message: "Invalid news item" });
      await storage.updateNews(newsId, newsData);
      await storage.createAuditEvent(req.user!.id, "admin.news.updated", "news", newsId);
      res.json({ message: "News updated" });
    } catch (error) {
      console.error("Update news error:", error);
      res.status(500).json({ message: "Failed to update news" });
    }
  });

  app.delete("/api/admin/news/:id", authenticateToken, requireAdmin, async (req, res) => {
    try {
      const newsId = Number(req.params.id);
      if (!Number.isSafeInteger(newsId) || newsId < 1) return res.status(400).json({ message: "Invalid news item" });
      await storage.deleteNews(newsId);
      await storage.createAuditEvent(req.user!.id, "admin.news.deactivated", "news", newsId);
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
      await storage.createAuditEvent(req.user!.id, "admin.config.updated", "system_config", undefined, { key });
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
