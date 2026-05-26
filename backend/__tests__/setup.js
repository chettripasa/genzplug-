// __tests__/setup.js
const mongoose = require("mongoose");

module.exports = async () => {
  process.env.NODE_ENV       = "test";
  process.env.JWT_SECRET     = "test_jwt_secret_must_be_32_chars_lo";
  process.env.JWT_REFRESH_SECRET = "test_refresh_32chars_secret_here_ok";
  process.env.STRIPE_SECRET_KEY  = "sk_test_dummy_key";
  process.env.AWS_REGION         = "us-east-1";
  process.env.AWS_S3_BUCKET      = "test-bucket";
  process.env.PORT               = "5001";
  console.log("✅  Test environment initialized");
};
