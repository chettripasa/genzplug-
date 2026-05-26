/**
 * GenZPlug — Auth Routes
 * POST /api/auth/register
 * POST /api/auth/login
 * POST /api/auth/google
 * POST /api/auth/apple
 * POST /api/auth/refresh
 * POST /api/auth/logout
 * POST /api/auth/forgot-password
 * POST /api/auth/reset-password
 * GET  /api/auth/verify-email/:token
 * GET  /api/auth/me
 */

const router     = require("express").Router();
const { body, validationResult } = require("express-validator");
const { OAuth2Client } = require("google-auth-library");
const jwt        = require("jsonwebtoken");
const crypto     = require("crypto");
const User       = require("../models/User");
const { Notification } = require("../models/Notification");
const { generateTokens, authenticate } = require("../middleware/auth");
const { AppError } = require("../middleware/errorHandler");
const { sendEmail } = require("../config/mailer");

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// ─── Validation helpers ───────────────────────────────────────────────────────
const validate = (req) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) throw new AppError(errors.array()[0].msg, 422);
};

// ─── POST /register ───────────────────────────────────────────────────────────
router.post("/register", [
  body("username").trim().isLength({ min: 3, max: 30 }).matches(/^[a-z0-9_]+$/i).withMessage("Username: 3-30 chars, letters/numbers/underscore only"),
  body("email").isEmail().normalizeEmail().withMessage("Valid email required"),
  body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
  body("displayName").trim().isLength({ min: 1, max: 50 }).withMessage("Display name required (max 50 chars)"),
], async (req, res, next) => {
  try {
    validate(req);
    const { username, email, password, displayName } = req.body;

    const existing = await User.findOne({ $or: [{ email }, { username: username.toLowerCase() }] });
    if (existing) {
      const field = existing.email === email ? "email" : "username";
      throw new AppError(`That ${field} is already taken`, 409);
    }

    const verifyToken = crypto.randomBytes(32).toString("hex");
    const user = await User.create({
      username: username.toLowerCase(),
      email,
      password,
      displayName,
      verifyToken,
    });

    // Send verification email
    try {
      await sendEmail({
        to:      email,
        subject: "Verify your GenZPlug account ⚡",
        html:    `<p>Click <a href="${process.env.CLIENT_URL}/verify/${verifyToken}">here</a> to verify your email.</p>`,
      });
    } catch (e) {
      console.warn("Email send failed:", e.message);
    }

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshTokens.push(refreshToken);
    await user.save({ validateBeforeSave: false });

    // Welcome notification
    await Notification.create({
      recipient: user._id,
      type:      "system",
      title:     "Welcome to GenZPlug! 🚀",
      body:      "Your account is ready. Start exploring servers, playing games, and creating content!",
    });

    const safe = user.toObject();
    delete safe.password;
    delete safe.verifyToken;
    delete safe.refreshTokens;

    res.status(201).json({ success: true, user: safe, accessToken, refreshToken });
  } catch (err) { next(err); }
});

// ─── POST /login ──────────────────────────────────────────────────────────────
router.post("/login", [
  body("email").isEmail().normalizeEmail(),
  body("password").notEmpty().withMessage("Password required"),
], async (req, res, next) => {
  try {
    validate(req);
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select("+password +refreshTokens");
    if (!user || !user.password) throw new AppError("Invalid credentials", 401);

    const valid = await user.comparePassword(password);
    if (!valid) throw new AppError("Invalid credentials", 401);
    if (user.isBanned) throw new AppError("Account suspended: " + (user.banReason || "contact support"), 403);

    user.isOnline = true;
    user.lastSeen = new Date();

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken]; // keep last 5
    await user.save({ validateBeforeSave: false });

    const safe = user.toObject();
    delete safe.password;
    delete safe.refreshTokens;

    res.json({ success: true, user: safe, accessToken, refreshToken });
  } catch (err) { next(err); }
});

// ─── POST /google ─────────────────────────────────────────────────────────────
router.post("/google", async (req, res, next) => {
  try {
    const { idToken } = req.body;
    if (!idToken) throw new AppError("Google ID token required", 400);

    const ticket  = await googleClient.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();
    const { sub: googleId, email, name, picture } = payload;

    let user = await User.findOne({ $or: [{ googleId }, { email }] }).select("+refreshTokens");
    if (!user) {
      const baseUsername = email.split("@")[0].toLowerCase().replace(/[^a-z0-9_]/g, "_");
      let username = baseUsername;
      let suffix = 1;
      while (await User.findOne({ username })) username = `${baseUsername}${suffix++}`;

      user = await User.create({
        googleId,
        email,
        displayName: name,
        username,
        avatar:     picture,
        isVerified: true,
      });
    } else if (!user.googleId) {
      user.googleId = googleId;
      if (!user.avatar) user.avatar = picture;
    }

    const { accessToken, refreshToken } = generateTokens(user._id);
    user.refreshTokens = [...(user.refreshTokens || []).slice(-4), refreshToken];
    user.isOnline = true;
    await user.save({ validateBeforeSave: false });

    const safe = user.toObject();
    delete safe.refreshTokens;

    res.json({ success: true, user: safe, accessToken, refreshToken });
  } catch (err) { next(err); }
});

// ─── POST /refresh ────────────────────────────────────────────────────────────
router.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) throw new AppError("Refresh token required", 400);

    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    if (decoded.type !== "refresh") throw new AppError("Invalid token type", 401);

    const user = await User.findById(decoded.id).select("+refreshTokens");
    if (!user || !user.refreshTokens.includes(refreshToken)) {
      throw new AppError("Refresh token revoked", 401);
    }

    const tokens = generateTokens(user._id);
    // Rotate refresh token
    user.refreshTokens = user.refreshTokens.filter(t => t !== refreshToken);
    user.refreshTokens.push(tokens.refreshToken);
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, ...tokens });
  } catch (err) {
    if (err.name === "TokenExpiredError") return next(new AppError("Refresh token expired, please log in again", 401));
    next(err);
  }
});

// ─── POST /logout ─────────────────────────────────────────────────────────────
router.post("/logout", authenticate, async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    const user = await User.findById(req.user._id).select("+refreshTokens");
    if (user) {
      if (refreshToken) user.refreshTokens = user.refreshTokens.filter(t => t !== refreshToken);
      user.isOnline = false;
      user.lastSeen = new Date();
      await user.save({ validateBeforeSave: false });
    }
    res.json({ success: true, message: "Logged out" });
  } catch (err) { next(err); }
});

// ─── POST /forgot-password ────────────────────────────────────────────────────
router.post("/forgot-password", [
  body("email").isEmail().normalizeEmail(),
], async (req, res, next) => {
  try {
    validate(req);
    const user = await User.findOne({ email: req.body.email });
    // Always respond 200 to prevent email enumeration
    if (user) {
      const token   = crypto.randomBytes(32).toString("hex");
      user.resetToken  = crypto.createHash("sha256").update(token).digest("hex");
      user.resetExpire = new Date(Date.now() + 30 * 60 * 1000); // 30 min
      await user.save({ validateBeforeSave: false });

      await sendEmail({
        to:      user.email,
        subject: "Reset your GenZPlug password",
        html:    `<p>Reset link (expires in 30 min):<br><a href="${process.env.CLIENT_URL}/reset-password/${token}">Click here</a></p>`,
      });
    }
    res.json({ success: true, message: "If that email exists, a reset link was sent." });
  } catch (err) { next(err); }
});

// ─── POST /reset-password ─────────────────────────────────────────────────────
router.post("/reset-password", [
  body("token").notEmpty(),
  body("password").isLength({ min: 8 }).withMessage("Password must be at least 8 characters"),
], async (req, res, next) => {
  try {
    validate(req);
    const hashed = crypto.createHash("sha256").update(req.body.token).digest("hex");
    const user   = await User.findOne({ resetToken: hashed, resetExpire: { $gt: Date.now() } })
      .select("+resetToken +resetExpire");

    if (!user) throw new AppError("Reset token is invalid or has expired", 400);

    user.password    = req.body.password;
    user.resetToken  = undefined;
    user.resetExpire = undefined;
    user.refreshTokens = []; // invalidate all sessions
    await user.save();

    res.json({ success: true, message: "Password updated successfully" });
  } catch (err) { next(err); }
});

// ─── GET /verify-email/:token ─────────────────────────────────────────────────
router.get("/verify-email/:token", async (req, res, next) => {
  try {
    const user = await User.findOne({ verifyToken: req.params.token });
    if (!user) throw new AppError("Invalid verification link", 400);

    user.isVerified  = true;
    user.verifyToken = undefined;
    await user.save({ validateBeforeSave: false });

    res.json({ success: true, message: "Email verified! You can now log in." });
  } catch (err) { next(err); }
});

// ─── GET /me ──────────────────────────────────────────────────────────────────
router.get("/me", authenticate, (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = router;
