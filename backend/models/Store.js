/**
 * GenZPlug — Store / Commerce Models
 */

const mongoose = require("mongoose");

// ─── Product ──────────────────────────────────────────────────────────────────
const variantSchema = new mongoose.Schema({
  name:     { type: String, required: true }, // e.g. "Size S", "Color Red"
  sku:      { type: String },
  price:    { type: Number, required: true, min: 0 },
  stock:    { type: Number, default: -1 },    // -1 = unlimited
}, { _id: true });

const productSchema = new mongoose.Schema({
  seller:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  name:        { type: String, required: true, maxlength: 200 },
  description: { type: String, maxlength: 5000 },
  category:    { type: String, enum: ["clothing","accessories","digital","art","music","other"], default: "other" },
  images:      [{ type: String }],
  price:       { type: Number, required: true, min: 0 },
  comparePrice:{ type: Number }, // original price for discounts
  variants:    [variantSchema],
  tags:        [{ type: String }],

  // Status
  status:      { type: String, enum: ["draft","active","paused","sold_out"], default: "draft" },
  isDigital:   { type: Boolean, default: false },
  digitalUrl:  { type: String }, // for digital downloads (signed URL)

  // Stats
  totalSold:   { type: Number, default: 0 },
  totalRevenue:{ type: Number, default: 0 },
  rating:      { type: Number, default: 0, min: 0, max: 5 },
  ratingCount: { type: Number, default: 0 },

  // Stripe
  stripePriceId:   { type: String },
  stripeProductId: { type: String },
}, { timestamps: true });

productSchema.index({ seller: 1, status: 1 });
productSchema.index({ category: 1, status: 1 });
productSchema.index({ name: "text", description: "text", tags: "text" });
productSchema.index({ totalSold: -1 });

// ─── Order ────────────────────────────────────────────────────────────────────
const orderItemSchema = new mongoose.Schema({
  product:   { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  seller:    { type: mongoose.Schema.Types.ObjectId, ref: "User",    required: true },
  name:      { type: String, required: true },
  variant:   { type: String },
  price:     { type: Number, required: true },
  quantity:  { type: Number, required: true, min: 1 },
  subtotal:  { type: Number, required: true },
}, { _id: false });

const shippingSchema = new mongoose.Schema({
  name:     { type: String },
  address1: { type: String },
  address2: { type: String },
  city:     { type: String },
  state:    { type: String },
  zip:      { type: String },
  country:  { type: String, default: "US" },
}, { _id: false });

const orderSchema = new mongoose.Schema({
  buyer:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  items:      [orderItemSchema],
  subtotal:   { type: Number, required: true },
  tax:        { type: Number, default: 0 },
  shipping:   { type: Number, default: 0 },
  total:      { type: Number, required: true },
  currency:   { type: String, default: "usd" },

  // Fulfillment
  status:     { type: String, enum: ["pending","paid","processing","shipped","delivered","cancelled","refunded"], default: "pending" },
  shippingAddress: shippingSchema,
  trackingNumber:  { type: String },
  trackingCarrier: { type: String },

  // Stripe
  stripePaymentIntentId: { type: String, unique: true, sparse: true },
  stripeReceiptUrl:      { type: String },

  notes:      { type: String, maxlength: 500 },
}, { timestamps: true });

orderSchema.index({ buyer: 1, createdAt: -1 });
orderSchema.index({ "items.seller": 1, createdAt: -1 });
orderSchema.index({ status: 1 });

// ─── Creator Tip / Subscription ───────────────────────────────────────────────
const tipSchema = new mongoose.Schema({
  from:      { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  to:        { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  amount:    { type: Number, required: true, min: 0.5 },
  currency:  { type: String, default: "usd" },
  message:   { type: String, maxlength: 280 },
  postId:    { type: mongoose.Schema.Types.ObjectId, ref: "Post" },
  stripePaymentIntentId: { type: String },
  platformFee: { type: Number }, // GenZPlug takes 10%
  creatorEarning: { type: Number },
}, { timestamps: true });

const subscriptionSchema = new mongoose.Schema({
  subscriber: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  creator:    { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  tier:       { type: String, enum: ["basic","standard","premium"], default: "basic" },
  price:      { type: Number, required: true },
  status:     { type: String, enum: ["active","cancelled","past_due","expired"], default: "active" },
  stripeSubscriptionId: { type: String },
  currentPeriodEnd: { type: Date },
  cancelAtPeriodEnd: { type: Boolean, default: false },
}, { timestamps: true });

subscriptionSchema.index({ subscriber: 1, creator: 1 }, { unique: true });
subscriptionSchema.index({ creator: 1, status: 1 });

const Product      = mongoose.model("Product", productSchema);
const Order        = mongoose.model("Order", orderSchema);
const Tip          = mongoose.model("Tip", tipSchema);
const Subscription = mongoose.model("Subscription", subscriptionSchema);

module.exports = { Product, Order, Tip, Subscription };
