require("dotenv").config();
const path = require("path");
const express = require("express");
const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);
const flash = require("connect-flash");
const passport = require("./config/passport");
const { pool } = require("./config/db");

const authRouter = require("./routes/authRouter");
const driveRouter = require("./routes/driveRouter");
const folderRouter = require("./routes/folderRouter");
const fileRouter = require("./routes/fileRouter");
const shareRouter = require("./routes/shareRouter");

const app = express();
const PORT = process.env.PORT || 3000;

function getSchemaFromDatabaseUrl(databaseUrl) {
  try {
    if (!databaseUrl) return "public";
    const parsed = new URL(databaseUrl);
    return parsed.searchParams.get("schema") || "public";
  } catch {
    return "public";
  }
}

const dbSchema = getSchemaFromDatabaseUrl(process.env.DATABASE_URL);

// Trust reverse proxy (Render / Railway / Nginx) for secure cookies & IP headers
app.set("trust proxy", 1);

// View engine setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Middleware: Parsers & Static assets
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Session setup with PostgreSQL persistent store
app.use(
  session({
    store: new pgSession({
      pool: pool,
      tableName: "session",
      schemaName: dbSchema,
      createTableIfMissing: true,
    }),
    secret: process.env.SESSION_SECRET || "supersecret_cloudvault_session_key_2026_odin",
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      httpOnly: true,
      sameSite: "lax",
      secure: "auto",
    },
  })
);

// Flash messages
app.use(flash());

// Passport authentication
app.use(passport.initialize());
app.use(passport.session());

// Global view variables accessible across all EJS templates
app.use((req, res, next) => {
  res.locals.currentUser = req.user || null;
  res.locals.successMessages = req.flash("success");
  res.locals.errorMessages = req.flash("error");
  res.locals.currentPath = req.path;
  next();
});

// Health check for Render
app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "novadrive" });
});

// Root route: redirect authenticated users to drive, guests to login
app.get("/", (req, res) => {
  if (req.isAuthenticated()) {
    return res.redirect("/drive");
  }
  return res.redirect("/login");
});

// Mount application routers
app.use("/", authRouter);
app.use("/drive", driveRouter);
app.use("/folders", folderRouter);
app.use("/files", fileRouter);
app.use("/share", shareRouter);

// 404 Handler
app.use((req, res, next) => {
  res.status(404).render("404", {
    title: "Page Not Found - NovaDrive",
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Application Error:", err);
  res.status(err.status || 500).render("error", {
    title: "Error - NovaDrive",
    message: err.message || "An unexpected server error occurred.",
    error: process.env.NODE_ENV === "development" ? err : {},
  });
});

// Start server if not required as a module (e.g. for testing)
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`🚀 NovaDrive running on http://localhost:${PORT}`);
  });
}

module.exports = app;
