import { users, transactions, products, purchases, news, systemConfig, budgets, savingsGoals, goalContributions, auditEvents, walletAdjustments, registerSchema, type User, type InsertUser, type Transaction, type InsertTransaction, type Product, type InsertProduct, type Purchase, type News, type InsertNews, type Budget, type InsertBudget, type SavingsGoal, type InsertSavingsGoal, type AuditEvent } from "@shared/schema";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { and, desc, eq, gte, lt, sql, sum } from "drizzle-orm";
import bcrypt from "bcryptjs";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

const client = postgres(process.env.DATABASE_URL);
const db = drizzle(client);

export interface IStorage {
  // User operations
  createUser(user: InsertUser): Promise<User>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserById(id: number): Promise<User | undefined>;
  getUserByEnrollment(enrollmentNumber: string): Promise<User | undefined>;
  getAllUsers(): Promise<User[]>;
  creditWallet(actorId: number, userId: number, amount: string, reason: string): Promise<void>;
  updateUserBalance(userId: number, newBalance: string): Promise<void>;
  blockUser(actorId: number, userId: number, blocked: boolean): Promise<void>;
  changeUserRole(actorId: number, userId: number, userType: "student" | "teacher" | "admin"): Promise<void>;
  verifyPassword(password: string, hashedPassword: string): Promise<boolean>;
  
  // Transaction operations
  createTransaction(transaction: InsertTransaction): Promise<Transaction>;
  getUserTransactions(userId: number): Promise<Transaction[]>;
  getAllTransactions(): Promise<Transaction[]>;
  
  // Product operations
  createProduct(product: InsertProduct): Promise<Product>;
  updateProduct(id: number, product: Partial<InsertProduct>): Promise<void>;
  deleteProduct(id: number): Promise<void>;
  getAllProducts(): Promise<Product[]>;
  getProductById(id: number): Promise<Product | undefined>;
  
  // Purchase operations
  createPurchase(purchase: { userId: number; productId: number; quantity: number }): Promise<Purchase>;
  createCheckout(userId: number, items: { productId: number; quantity: number }[]): Promise<Purchase[]>;
  getUserPurchases(userId: number): Promise<Purchase[]>;
  
  // News operations
  createNews(news: InsertNews): Promise<News>;
  updateNews(id: number, news: Partial<InsertNews>): Promise<void>;
  deleteNews(id: number): Promise<void>;
  getAllNews(): Promise<News[]>;
  
  // System configuration
  getConfig(key: string): Promise<string | undefined>;
  setConfig(key: string, value: string): Promise<void>;
  
  // Statistics
  getTotalUsers(): Promise<number>;
  getTotalASInCirculation(): Promise<string>;
  saveBudget(userId: number, budget: InsertBudget): Promise<Budget>;
  getBudgets(userId: number): Promise<Budget[]>;
  deleteBudget(userId: number, budgetId: number): Promise<void>;
  createSavingsGoal(userId: number, goal: InsertSavingsGoal): Promise<SavingsGoal>;
  getSavingsGoals(userId: number): Promise<SavingsGoal[]>;
  updateSavingsGoalBalance(userId: number, goalId: number, amount: string, direction: "deposit" | "withdrawal"): Promise<void>;
  getSpendingOverview(userId: number): Promise<{ monthly: { month: string; spent: string }[]; categories: { category: string; spent: string }[] }>;
  createAuditEvent(actorUserId: number, action: string, entityType: string, entityId?: number, details?: Record<string, unknown>): Promise<void>;
  getRecentAuditEvents(): Promise<AuditEvent[]>;
  
  // Database initialization
  initializeDatabase(): Promise<void>;
}

export class DrizzleStorage implements IStorage {
  private async generateEnrollmentNumber(): Promise<string> {
    let attempts = 0;
    const maxAttempts = 100;
    
    while (attempts < maxAttempts) {
      // Get all existing enrollment numbers
      const result = await db.select({ enrollmentNumber: users.enrollmentNumber }).from(users);
      
      const existingNumbers = new Set(
        result
          .map(r => r.enrollmentNumber)
          .filter(en => en.startsWith('MAT-') && !en.includes('ADMIN'))
          .map(en => {
            const num = en.replace('MAT-', '');
            return parseInt(num);
          })
          .filter(num => !isNaN(num))
      );
      
      // Find the next available number starting from 1
      let nextNumber = 1;
      while (existingNumbers.has(nextNumber)) {
        nextNumber++;
      }
      
      const newEnrollmentNumber = `MAT-${String(nextNumber).padStart(4, '0')}`;
      
      // Double-check that this number doesn't exist
      const existingUser = await this.getUserByEnrollment(newEnrollmentNumber);
      if (!existingUser) {
        return newEnrollmentNumber;
      }
      
      attempts++;
    }
    
    // Fallback: use timestamp-based number if all else fails
    const timestamp = Date.now().toString().slice(-4);
    return `MAT-${timestamp}`;
  }

  async createUser(userData: InsertUser): Promise<User> {
    const hashedPassword = await bcrypt.hash(userData.password, 12);
    const enrollmentNumber = await this.generateEnrollmentNumber();
    
    const [user] = await db.insert(users).values({
      ...userData,
      password: hashedPassword,
      enrollmentNumber,
    }).returning();
    
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }

  async getUserById(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEnrollment(enrollmentNumber: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.enrollmentNumber, enrollmentNumber));
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(users.createdAt);
  }

  async creditWallet(actorId: number, userId: number, amount: string, reason: string): Promise<void> {
    if (actorId === userId) throw new Error("CANNOT_CREDIT_SELF");
    await db.transaction(async (tx) => {
      const [creditedUser] = await tx.update(users)
        .set({ balance: sql`${users.balance} + ${amount}` })
        .where(and(eq(users.id, userId), eq(users.isBlocked, false)))
        .returning({ id: users.id });
      if (!creditedUser) throw new Error("USER_UNAVAILABLE");

      await tx.insert(walletAdjustments).values({ actorUserId: actorId, userId, amount, reason });
      await tx.insert(auditEvents).values({
        actorUserId: actorId,
        action: "admin.wallet.credited",
        entityType: "user",
        entityId: userId,
        details: { amount, reason },
      });
    });
  }

  async updateUserBalance(userId: number, newBalance: string): Promise<void> {
    await db.update(users).set({ balance: newBalance }).where(eq(users.id, userId));
  }

  async blockUser(actorId: number, userId: number, blocked: boolean): Promise<void> {
    if (blocked && actorId === userId) throw new Error("CANNOT_BLOCK_SELF");
    await db.transaction(async (tx) => {
      if (blocked) {
        await tx.select({ id: users.id }).from(users)
          .where(and(eq(users.userType, "admin"), eq(users.isBlocked, false)))
          .orderBy(users.id)
          .for("update");
      }
      const [target] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
      if (!target) throw new Error("USER_NOT_FOUND");
      if (blocked && target.userType === "admin" && !target.isBlocked) {
        const [adminCount] = await tx.select({ count: sql<number>`count(*)` })
          .from(users)
          .where(and(eq(users.userType, "admin"), eq(users.isBlocked, false)));
        if (Number(adminCount.count) <= 1) throw new Error("LAST_ACTIVE_ADMIN");
      }
      await tx.update(users).set({ isBlocked: blocked }).where(eq(users.id, userId));
      await tx.insert(auditEvents).values({
        actorUserId: actorId,
        action: blocked ? "admin.user.blocked" : "admin.user.unblocked",
        entityType: "user",
        entityId: userId,
      });
    });
  }

  async changeUserRole(actorId: number, userId: number, userType: "student" | "teacher" | "admin"): Promise<void> {
    if (actorId === userId && userType !== "admin") throw new Error("CANNOT_DEMOTE_SELF");

    await db.transaction(async (tx) => {
      if (userType !== "admin") {
        await tx.select({ id: users.id }).from(users)
          .where(and(eq(users.userType, "admin"), eq(users.isBlocked, false)))
          .orderBy(users.id)
          .for("update");
      }
      const [target] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
      if (!target) throw new Error("USER_NOT_FOUND");

      if (target.userType === "admin" && userType !== "admin" && !target.isBlocked) {
        const [adminCount] = await tx.select({ count: sql<number>`count(*)` })
          .from(users)
          .where(and(eq(users.userType, "admin"), eq(users.isBlocked, false)));
        if (Number(adminCount.count) <= 1) throw new Error("LAST_ACTIVE_ADMIN");
      }

      await tx.update(users).set({ userType }).where(eq(users.id, userId));
      await tx.insert(auditEvents).values({
        actorUserId: actorId,
        action: "admin.user.role_changed",
        entityType: "user",
        entityId: userId,
        details: { userType },
      });
    });
  }

  async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return await bcrypt.compare(password, hashedPassword);
  }

  async createTransaction(transaction: InsertTransaction): Promise<Transaction> {
    return db.transaction(async (tx) => {
      const amount = transaction.amount.toString();
      const [debitedUser] = await tx.update(users)
        .set({ balance: sql`${users.balance} - ${amount}` })
        .where(and(
          eq(users.id, transaction.fromUserId),
          gte(users.balance, amount),
          eq(users.isBlocked, false),
        ))
        .returning({ id: users.id });

      if (!debitedUser) {
        throw new Error("INSUFFICIENT_BALANCE_OR_BLOCKED");
      }

      const [recipient] = await tx.update(users)
        .set({ balance: sql`${users.balance} + ${amount}` })
        .where(and(eq(users.id, transaction.toUserId), eq(users.isBlocked, false)))
        .returning({ id: users.id });

      if (!recipient) {
        throw new Error("RECIPIENT_UNAVAILABLE");
      }

      const [created] = await tx.insert(transactions).values(transaction).returning();
      await tx.insert(auditEvents).values({
        actorUserId: transaction.fromUserId,
        action: "transfer.completed",
        entityType: "transaction",
        entityId: created.id,
        details: { amount, category: transaction.category },
      });
      return created;
    });
  }

  async getUserTransactions(userId: number): Promise<Transaction[]> {
    return await db.select().from(transactions)
      .where(sql`${transactions.fromUserId} = ${userId} OR ${transactions.toUserId} = ${userId}`)
      .orderBy(desc(transactions.createdAt));
  }

  async getAllTransactions(): Promise<Transaction[]> {
    return await db.select().from(transactions).orderBy(desc(transactions.createdAt));
  }

  async createProduct(product: InsertProduct): Promise<Product> {
    const [newProduct] = await db.insert(products).values(product).returning();
    return newProduct;
  }

  async updateProduct(id: number, product: Partial<InsertProduct>): Promise<void> {
    await db.update(products).set(product).where(eq(products.id, id));
  }

  async deleteProduct(id: number): Promise<void> {
    await db.update(products).set({ isActive: false }).where(eq(products.id, id));
  }

  async getAllProducts(): Promise<Product[]> {
    return await db.select().from(products).where(eq(products.isActive, true));
  }

  async getProductById(id: number): Promise<Product | undefined> {
    const [product] = await db.select().from(products).where(eq(products.id, id));
    return product;
  }

  async createPurchase(purchaseData: { userId: number; productId: number; quantity: number }): Promise<Purchase> {
    return db.transaction(async (tx) => {
      const [user] = await tx.select().from(users)
        .where(and(eq(users.id, purchaseData.userId), eq(users.isBlocked, false)))
        .for("update");
      const [product] = await tx.select().from(products)
        .where(and(eq(products.id, purchaseData.productId), eq(products.isActive, true)))
        .for("update");

      if (!user) throw new Error("USER_UNAVAILABLE");
      if (!product) throw new Error("PRODUCT_UNAVAILABLE");
      if (!Number.isInteger(purchaseData.quantity) || purchaseData.quantity < 1) {
        throw new Error("INVALID_QUANTITY");
      }
      if (product.stock < purchaseData.quantity) throw new Error("INSUFFICIENT_STOCK");

      const unitPriceCents = Math.round(Number(product.price) * 100);
      const totalAmount = ((unitPriceCents * purchaseData.quantity) / 100).toFixed(2);
      if (Number(user.balance) < Number(totalAmount)) throw new Error("INSUFFICIENT_BALANCE");

      const receiptCode = `REC-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
      const [purchase] = await tx.insert(purchases).values({
        ...purchaseData,
        totalAmount,
        receiptCode,
      }).returning();

      await tx.update(users)
        .set({ balance: sql`${users.balance} - ${totalAmount}` })
        .where(eq(users.id, purchaseData.userId));
      await tx.update(products)
        .set({ stock: product.stock - purchaseData.quantity })
        .where(eq(products.id, purchaseData.productId));
      await tx.insert(auditEvents).values({
        actorUserId: purchaseData.userId,
        action: "purchase.completed",
        entityType: "purchase",
        entityId: purchase.id,
        details: { amount: totalAmount, quantity: purchaseData.quantity },
      });

      return purchase;
    });
  }

  async createCheckout(userId: number, items: { productId: number; quantity: number }[]): Promise<Purchase[]> {
    return db.transaction(async (tx) => {
      const [user] = await tx.select().from(users)
        .where(and(eq(users.id, userId), eq(users.isBlocked, false)))
        .for("update");
      if (!user) throw new Error("USER_UNAVAILABLE");

      const lockedProducts = new Map<number, Product>();
      for (const item of [...items].sort((left, right) => left.productId - right.productId)) {
        const [product] = await tx.select().from(products)
          .where(and(eq(products.id, item.productId), eq(products.isActive, true)))
          .for("update");
        if (!product) throw new Error("PRODUCT_UNAVAILABLE");
        if (product.stock < item.quantity) throw new Error("INSUFFICIENT_STOCK");
        lockedProducts.set(product.id, product);
      }

      const totalCents = items.reduce((sumCents, item) => {
        const product = lockedProducts.get(item.productId)!;
        return sumCents + Math.round(Number(product.price) * 100) * item.quantity;
      }, 0);
      const totalAmount = (totalCents / 100).toFixed(2);
      if (Number(user.balance) < Number(totalAmount)) throw new Error("INSUFFICIENT_BALANCE");

      await tx.update(users)
        .set({ balance: sql`${users.balance} - ${totalAmount}` })
        .where(eq(users.id, userId));

      const createdPurchases: Purchase[] = [];
      for (const item of items) {
        const product = lockedProducts.get(item.productId)!;
        await tx.update(products)
          .set({ stock: product.stock - item.quantity })
          .where(eq(products.id, product.id));

        const itemTotal = ((Math.round(Number(product.price) * 100) * item.quantity) / 100).toFixed(2);
        const [purchase] = await tx.insert(purchases).values({
          userId,
          productId: product.id,
          quantity: item.quantity,
          totalAmount: itemTotal,
          receiptCode: `REC-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
        }).returning();
        createdPurchases.push(purchase);
      }

      await tx.insert(auditEvents).values({
        actorUserId: userId,
        action: "purchase.checkout_completed",
        entityType: "checkout",
        details: { totalAmount, itemCount: createdPurchases.length },
      });
      return createdPurchases;
    });
  }

  async getUserPurchases(userId: number): Promise<Purchase[]> {
    return await db.select().from(purchases)
      .where(eq(purchases.userId, userId))
      .orderBy(desc(purchases.createdAt));
  }

  async createNews(newsData: InsertNews): Promise<News> {
    const [newNews] = await db.insert(news).values(newsData).returning();
    return newNews;
  }

  async updateNews(id: number, newsData: Partial<InsertNews>): Promise<void> {
    await db.update(news).set(newsData).where(eq(news.id, id));
  }

  async deleteNews(id: number): Promise<void> {
    await db.update(news).set({ isActive: false }).where(eq(news.id, id));
  }

  async getAllNews(): Promise<News[]> {
    return await db.select().from(news).where(eq(news.isActive, true)).orderBy(desc(news.createdAt));
  }

  async getConfig(key: string): Promise<string | undefined> {
    const [config] = await db.select().from(systemConfig).where(eq(systemConfig.key, key));
    return config?.value;
  }

  async setConfig(key: string, value: string): Promise<void> {
    await db.insert(systemConfig).values({ key, value })
      .onConflictDoUpdate({ 
        target: systemConfig.key, 
        set: { value, updatedAt: sql`now()` } 
      });
  }

  async getTotalUsers(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(users);
    return result[0]?.count || 0;
  }

  async getTotalASInCirculation(): Promise<string> {
    const [wallets] = await db.select({ total: sum(users.balance) }).from(users);
    const [goals] = await db.select({ total: sum(savingsGoals.savedAmount) }).from(savingsGoals);
    return (Number(wallets?.total || "0") + Number(goals?.total || "0")).toFixed(2);
  }

  async saveBudget(userId: number, budget: InsertBudget): Promise<Budget> {
    return db.transaction(async (tx) => {
      const [savedBudget] = await tx.insert(budgets).values({ ...budget, userId })
        .onConflictDoUpdate({
          target: [budgets.userId, budgets.category],
          set: { monthlyLimit: budget.monthlyLimit },
        }).returning();
      await tx.insert(auditEvents).values({
        actorUserId: userId,
        action: "budget.saved",
        entityType: "budget",
        entityId: savedBudget.id,
        details: { category: savedBudget.category, monthlyLimit: savedBudget.monthlyLimit },
      });
      return savedBudget;
    });
  }

  async getBudgets(userId: number): Promise<Budget[]> {
    return db.select().from(budgets).where(eq(budgets.userId, userId)).orderBy(budgets.category);
  }

  async deleteBudget(userId: number, budgetId: number): Promise<void> {
    await db.transaction(async (tx) => {
      const [deleted] = await tx.delete(budgets)
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId)))
        .returning();
      if (deleted) {
        await tx.insert(auditEvents).values({
          actorUserId: userId,
          action: "budget.deleted",
          entityType: "budget",
          entityId: deleted.id,
        });
      }
    });
  }

  async createSavingsGoal(userId: number, goal: InsertSavingsGoal): Promise<SavingsGoal> {
    return db.transaction(async (tx) => {
      const [createdGoal] = await tx.insert(savingsGoals).values({ ...goal, userId }).returning();
      await tx.insert(auditEvents).values({
        actorUserId: userId,
        action: "savings_goal.created",
        entityType: "savings_goal",
        entityId: createdGoal.id,
        details: { targetAmount: createdGoal.targetAmount },
      });
      return createdGoal;
    });
  }

  async getSavingsGoals(userId: number): Promise<SavingsGoal[]> {
    return db.select().from(savingsGoals)
      .where(eq(savingsGoals.userId, userId))
      .orderBy(desc(savingsGoals.createdAt));
  }

  async updateSavingsGoalBalance(
    userId: number,
    goalId: number,
    amount: string,
    direction: "deposit" | "withdrawal",
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const [goal] = await tx.select().from(savingsGoals)
        .where(and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)))
        .for("update");
      if (!goal) throw new Error("GOAL_NOT_FOUND");

      const amountCents = Math.round(Number(amount) * 100);
      const savedCents = Math.round(Number(goal.savedAmount) * 100);
      const targetCents = Math.round(Number(goal.targetAmount) * 100);

      if (direction === "deposit") {
        if (savedCents + amountCents > targetCents) throw new Error("GOAL_TARGET_EXCEEDED");
        const [debitedUser] = await tx.update(users)
          .set({ balance: sql`${users.balance} - ${amount}` })
          .where(and(eq(users.id, userId), gte(users.balance, amount), eq(users.isBlocked, false)))
          .returning({ id: users.id });
        if (!debitedUser) throw new Error("INSUFFICIENT_BALANCE_OR_BLOCKED");
        await tx.update(savingsGoals)
          .set({ savedAmount: sql`${savingsGoals.savedAmount} + ${amount}` })
          .where(eq(savingsGoals.id, goalId));
      } else {
        if (amountCents > savedCents) throw new Error("INSUFFICIENT_GOAL_BALANCE");
        const [creditedUser] = await tx.update(users)
          .set({ balance: sql`${users.balance} + ${amount}` })
          .where(and(eq(users.id, userId), eq(users.isBlocked, false)))
          .returning({ id: users.id });
        if (!creditedUser) throw new Error("USER_UNAVAILABLE");
        await tx.update(savingsGoals)
          .set({ savedAmount: sql`${savingsGoals.savedAmount} - ${amount}` })
          .where(eq(savingsGoals.id, goalId));
      }

      await tx.insert(goalContributions).values({ goalId, userId, amount, direction });
      await tx.insert(auditEvents).values({
        actorUserId: userId,
        action: `savings_goal.${direction}`,
        entityType: "savings_goal",
        entityId: goalId,
        details: { amount },
      });
    });
  }

  async getSpendingOverview(userId: number): Promise<{
    monthly: { month: string; spent: string }[];
    categories: { category: string; spent: string }[];
  }> {
    const now = new Date();
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const transferRows = await db.select({
      month: sql<string>`to_char(date_trunc('month', ${transactions.createdAt}), 'YYYY-MM')`,
      category: transactions.category,
      spent: sql<string>`coalesce(sum(${transactions.amount}), 0)`,
    }).from(transactions)
      .where(and(eq(transactions.fromUserId, userId), gte(transactions.createdAt, start)))
      .groupBy(sql`date_trunc('month', ${transactions.createdAt})`, transactions.category);
    const purchaseRows = await db.select({
      month: sql<string>`to_char(date_trunc('month', ${purchases.createdAt}), 'YYYY-MM')`,
      category: products.category,
      spent: sql<string>`coalesce(sum(${purchases.totalAmount}), 0)`,
    }).from(purchases)
      .innerJoin(products, eq(purchases.productId, products.id))
      .where(and(eq(purchases.userId, userId), gte(purchases.createdAt, start)))
      .groupBy(sql`date_trunc('month', ${purchases.createdAt})`, products.category);

    const monthTotals = new Map<string, number>();
    const categoryTotals = new Map<string, number>();
    const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const addSpending = (rows: { month: string; category: string; spent: string }[]) => {
      for (const row of rows) {
        const value = Number(row.spent);
        monthTotals.set(row.month, (monthTotals.get(row.month) || 0) + value);
        if (row.month === currentMonth) {
          categoryTotals.set(row.category, (categoryTotals.get(row.category) || 0) + value);
        }
      }
    };
    addSpending(transferRows);
    addSpending(purchaseRows);

    const monthly = Array.from({ length: 6 }, (_, index) => {
      const monthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1));
      const month = `${monthDate.getUTCFullYear()}-${String(monthDate.getUTCMonth() + 1).padStart(2, "0")}`;
      return { month, spent: (monthTotals.get(month) || 0).toFixed(2) };
    });

    return {
      monthly,
      categories: Array.from(categoryTotals.entries())
        .map(([category, spent]) => ({ category, spent: spent.toFixed(2) }))
        .sort((left, right) => Number(right.spent) - Number(left.spent)),
    };
  }

  async createAuditEvent(
    actorUserId: number,
    action: string,
    entityType: string,
    entityId?: number,
    details: Record<string, unknown> = {},
  ): Promise<void> {
    await db.insert(auditEvents).values({ actorUserId, action, entityType, entityId, details });
  }

  async getRecentAuditEvents(): Promise<AuditEvent[]> {
    return db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(100);
  }

  async initializeDatabase(): Promise<void> {
    const bootstrapEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
    const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
    if (Boolean(bootstrapEmail) !== Boolean(bootstrapPassword)) {
      throw new Error("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set together");
    }
    if (bootstrapEmail && bootstrapPassword && !(await this.getUserByEmail(bootstrapEmail))) {
      const bootstrapAdmin = registerSchema.parse({
        email: bootstrapEmail,
        password: bootstrapPassword,
        name: process.env.BOOTSTRAP_ADMIN_NAME?.trim() || "AlternApp Admin",
      });
      await this.createUser({
        ...bootstrapAdmin,
        userType: "admin",
      });
    }

    // Set default exchange rate
    const exchangeRate = await this.getConfig("exchange_rate");
    if (!exchangeRate) {
      await this.setConfig("exchange_rate", "300");
    }
  }
}

export const storage = new DrizzleStorage();
