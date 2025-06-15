import { users, transactions, products, purchases, news, systemConfig, type User, type InsertUser, type Transaction, type InsertTransaction, type Product, type InsertProduct, type Purchase, type InsertPurchase, type News, type InsertNews } from "@shared/schema";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { eq, desc, sum, sql, like, ne } from "drizzle-orm";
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
  updateUserBalance(userId: number, newBalance: string): Promise<void>;
  blockUser(userId: number, blocked: boolean): Promise<void>;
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
  createPurchase(purchase: InsertPurchase): Promise<Purchase>;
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
    const hashedPassword = await bcrypt.hash(userData.password, 10);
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

  async updateUserBalance(userId: number, newBalance: string): Promise<void> {
    await db.update(users).set({ balance: newBalance }).where(eq(users.id, userId));
  }

  async blockUser(userId: number, blocked: boolean): Promise<void> {
    await db.update(users).set({ isBlocked: blocked }).where(eq(users.id, userId));
  }

  async verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
    return await bcrypt.compare(password, hashedPassword);
  }

  async createTransaction(transaction: InsertTransaction): Promise<Transaction> {
    const [newTransaction] = await db.insert(transactions).values(transaction).returning();
    
    // Update balances
    const fromUser = await this.getUserById(transaction.fromUserId);
    const toUser = await this.getUserById(transaction.toUserId);
    
    if (fromUser && toUser) {
      const fromNewBalance = (parseFloat(fromUser.balance) - parseFloat(transaction.amount.toString())).toString();
      const toNewBalance = (parseFloat(toUser.balance) + parseFloat(transaction.amount.toString())).toString();
      
      await this.updateUserBalance(transaction.fromUserId, fromNewBalance);
      await this.updateUserBalance(transaction.toUserId, toNewBalance);
    }
    
    return newTransaction;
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

  async createPurchase(purchaseData: InsertPurchase): Promise<Purchase> {
    const receiptCode = `REC-${Date.now()}-${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
    
    const [purchase] = await db.insert(purchases).values({
      ...purchaseData,
      receiptCode,
    }).returning();
    
    // Update user balance and product stock
    const user = await this.getUserById(purchaseData.userId);
    const product = await this.getProductById(purchaseData.productId);
    
    if (user && product) {
      const newBalance = (parseFloat(user.balance) - parseFloat(purchaseData.totalAmount.toString())).toString();
      const newStock = product.stock - (purchaseData.quantity || 1);
      
      await this.updateUserBalance(purchaseData.userId, newBalance);
      await this.updateProduct(purchaseData.productId, { stock: newStock });
    }
    
    return purchase;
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
    const result = await db.select({ total: sum(users.balance) }).from(users);
    return result[0]?.total || "0";
  }

  async initializeDatabase(): Promise<void> {
    // Create admin users if they don't exist
    const admin1 = await this.getUserByEmail("Alteradmin1@alternapp.com");
    if (!admin1) {
      await db.insert(users).values({
        email: "Alteradmin1@alternapp.com",
        password: await bcrypt.hash("Altern-App-SRL-admin", 10),
        name: "Alteradmin1",
        enrollmentNumber: "MAT-ADMIN1",
        userType: "admin",
        balance: "500",
      });
    }

    const admin2 = await this.getUserByEmail("Alteradmin2@alternapp.com");
    if (!admin2) {
      await db.insert(users).values({
        email: "Alteradmin2@alternapp.com",
        password: await bcrypt.hash("Altern-App-SRL-admin", 10),
        name: "Alteradmin2",
        enrollmentNumber: "MAT-ADMIN2",
        userType: "admin",
        balance: "500",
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
