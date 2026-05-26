/**
 * GenZPlug — Auth Middleware
 * JWT verification + optional admin/moderator guards
 */

const jwt      = require("jsonwebtoken");
const User     = require("../models/User");
const { AppError } = require("./errorHandler");

// ─── Core JWT verify ─────────────────────────────────────────────────────────
const authenticate = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new AppError("No token provided", 401);
    }

    const token   = header.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id)
      .select("-password -__v")
      .lean();

    if (!user)          throw new AppError("User not found", 401);
    if (user.isBanned)  throw new AppError("Account suspended", 403);

    req.user = user;
    next();
  } catch (err) {
    if (err.name === "JsonWebTokenError")  return next(new AppError("Invalid token", 401));
    if (err.name === "TokenExpiredError")  return next(new AppError("Token expired", 401));
    next(err);
  }
};

// ─── Role guards ─────────────────────────────────────────────────────────────
const requireAdmin = (req, res, next) => {
  if (req.user.role !== "admin") {
    return next(new AppError("Admin access required", 403));
  }
  next();
};

const requireModerator = (req, res, next) => {
  if (!["admin", "moderator"].includes(req.user.role)) {
    return next(new AppError("Moderator access required", 403));
  }
  next();
};

const requireCreator = (req, res, next) => {
  if (!req.user.isCreator && req.user.role !== "admin") {
    return next(new AppError("Creator account required", 403));
  }
  next();
};

// ─── Optional auth (does not fail if no token) ───────────────────────────────
const optionalAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) return next();

    const token   = header.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user    = await User.findById(decoded.id).select("-password").lean();

    if (user && !user.isBanned) req.user = user;
    next();
  } catch {
    next(); // silently continue without auth
  }
};

// ─── Socket auth (used in socket/index.js) ───────────────────────────────────
const verifySocketToken = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user    = await User.findById(decoded.id).select("-password").lean();
  if (!user || user.isBanned) throw new Error("Unauthorized socket");
  return user;
};

// ─── Token generator ─────────────────────────────────────────────────────────
const generateTokens = (userId) => {
  const accessToken = jwt.sign(
    { id: userId },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRE || "7d" }
  );
  const refreshToken = jwt.sign(
    { id: userId, type: "refresh" },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "30d" }
  );
  return { accessToken, refreshToken };
};

module.exports = {
  authenticate,
  requireAdmin,
  requireModerator,
  requireCreator,
  optionalAuth,
  verifySocketToken,
  generateTokens,
};
