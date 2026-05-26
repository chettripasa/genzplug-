/**
 * GenZPlug — Centralized Error Handler
 */

class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.code       = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

const errorHandler = (err, req, res, next) => {
  let { statusCode = 500, message, code } = err;

  // Mongoose validation
  if (err.name === "ValidationError") {
    statusCode = 422;
    const errors = Object.values(err.errors).map(e => e.message);
    message = errors.join(", ");
  }
  // Mongoose duplicate key
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue)[0];
    message = `${field} already exists`;
  }
  // Mongoose cast error
  if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }
  // Multer file size
  if (err.code === "LIMIT_FILE_SIZE") {
    statusCode = 413;
    message = "File too large";
  }

  if (process.env.NODE_ENV !== "production") {
    console.error(`[${new Date().toISOString()}] ${err.stack}`);
  }

  res.status(statusCode).json({
    success: false,
    error: message || "Internal server error",
    ...(code && { code }),
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
  });
};

module.exports = { AppError, errorHandler };
