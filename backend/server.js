/**
 * GenZPlug — Main Server
 * Node.js + Express + Socket.io + MongoDB
 */

require("dotenv").config();
const express      = require("express");
const http         = require("http");
const cors         = require("cors");
const helmet       = require("helmet");
const morgan       = require("morgan");
const rateLimit    = require("express-rate-limit");
const compression  = require("compression");
const mongoose     = require("mongoose");
const path         = require("path");

const { initSocket }      = require("./socket");
const authRoutes          = require("./routes/auth");
const userRoutes          = require("./routes/users");
const postRoutes          = require("./routes/posts");
const serverRoutes        = require("./routes/servers");
const messageRoutes       = require("./routes/messages");
const watchRoutes         = require("./routes/watch");
const gameRoutes          = require("./routes/games");
const creatorRoutes       = require("./routes/creator");
const storeRoutes         = require("./routes/store");
const notifRoutes         = require("./routes/notifications");
const searchRoutes        = require("./routes/search");
const adminRoutes         = require("./routes/admin");
const uploadRoutes        = require("./routes/upload");
const { errorHandler }    = require("./middleware/errorHandler");
const { authenticate }    = require("./middleware/auth");

const app    = express();
const server = http.createServer(app);

// ─── Database ────────────────────────────────────────────────────────────────
mongoose
  .connect(process.env.MONGODB_URI, {
    useNewUrlParser:    true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅  MongoDB connected"))
  .catch(err => { console.error("❌  MongoDB error:", err); process.exit(1); });

// ─── Security & Middleware ────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({
  origin:      process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true,
  methods:     ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
}));
app.use(compression());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// ─── Rate Limiting ───────────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max:      300,
  message:  { error: "Too many requests, please try again later." },
  standardHeaders: true,
  legacyHeaders:   false,
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max:      10,
  message:  { error: "Too many auth attempts, please try again later." },
});
const uploadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max:      50,
  message:  { error: "Upload limit reached. Please wait." },
});

app.use("/api/", globalLimiter);
app.use("/api/auth/", authLimiter);
app.use("/api/upload/", uploadLimiter);

// ─── Health Check ────────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  res.json({
    status:    "ok",
    version:   process.env.npm_package_version || "2.0.0",
    timestamp: new Date().toISOString(),
    env:       process.env.NODE_ENV,
  });
});

// ─── API Routes ──────────────────────────────────────────────────────────────
app.use("/api/auth",          authRoutes);
app.use("/api/users",         authenticate, userRoutes);
app.use("/api/posts",         authenticate, postRoutes);
app.use("/api/servers",       authenticate, serverRoutes);
app.use("/api/messages",      authenticate, messageRoutes);
app.use("/api/watch",         authenticate, watchRoutes);
app.use("/api/games",         authenticate, gameRoutes);
app.use("/api/creator",       authenticate, creatorRoutes);
app.use("/api/store",         authenticate, storeRoutes);
app.use("/api/notifications", authenticate, notifRoutes);
app.use("/api/search",        authenticate, searchRoutes);
app.use("/api/admin",         authenticate, adminRoutes);
app.use("/api/upload",        authenticate, uploadRoutes);

// ─── Static Files (production) ───────────────────────────────────────────────
if (process.env.NODE_ENV === "production") {
  app.use(express.static(path.join(__dirname, "../frontend/dist")));
  app.get("*", (req, res) => {
    res.sendFile(path.join(__dirname, "../frontend/dist/index.html"));
  });
}

// ─── 404 Catch ───────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// ─── Error Handler ───────────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Socket.io ───────────────────────────────────────────────────────────────
initSocket(server);

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`🚀  GenZPlug server running on port ${PORT}`);
  console.log(`🌍  Environment: ${process.env.NODE_ENV || "development"}`);
});

module.exports = { app, server };
