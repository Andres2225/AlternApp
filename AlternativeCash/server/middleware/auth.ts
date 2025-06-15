import { Request, Response, NextFunction } from "express";
import { storage } from "../storage";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        email: string;
        name: string;
        enrollmentNumber: string;
        userType: string;
        balance: string;
      };
    }
  }
}

export async function authenticateToken(req: Request, res: Response, next: NextFunction) {
  const userId = req.session?.userId;
  
  if (!userId) {
    return res.status(401).json({ message: "Authentication required" });
  }
  
  try {
    const user = await storage.getUserById(userId);
    if (!user || user.isBlocked) {
      return res.status(401).json({ message: "User not found or blocked" });
    }
    
    req.user = {
      id: user.id,
      email: user.email,
      name: user.name,
      enrollmentNumber: user.enrollmentNumber,
      userType: user.userType,
      balance: user.balance,
    };
    
    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user || req.user.userType !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  next();
}
