import { Pool } from "pg";

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 8,
});

pool.on("error", (err) => {
  console.error("[pg] pool error:", err.message);
});
