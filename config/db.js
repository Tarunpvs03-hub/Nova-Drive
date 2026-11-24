const { PrismaClient } = require("@prisma/client");
const { Pool } = require("pg");
require("dotenv").config();

const prisma = new PrismaClient({
  log: process.env.NODE_ENV === "development" ? ["query", "error", "warn"] : ["error"],
});

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

module.exports = {
  prisma,
  pool,
};
