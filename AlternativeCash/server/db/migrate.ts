import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { readFileSync } from "fs";
import { join } from "path";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required");
}

const client = postgres(process.env.DATABASE_URL);
const db = drizzle(client);

export async function runMigrations() {
  try {
    console.log("Running database migrations...");
    
    // Read and execute the initial migration
    const migrationPath = join(process.cwd(), "migrations", "0001_initial.sql");
    const migrationSQL = readFileSync(migrationPath, "utf8");
    
    // Split the SQL into individual statements and execute them
    const statements = migrationSQL
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    
    for (const statement of statements) {
      try {
        await client.unsafe(statement);
      } catch (error) {
        // Ignore errors for statements that already exist
        if (!error.message?.includes('already exists')) {
          console.error("Migration error:", error);
          throw error;
        }
      }
    }
    
    console.log("Database migrations completed successfully");
  } catch (error) {
    console.error("Failed to run migrations:", error);
    throw error;
  }
}

// Auto-run migrations if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      console.log("Migrations completed");
      process.exit(0);
    })
    .catch((error) => {
      console.error("Migration failed:", error);
      process.exit(1);
    });
}
