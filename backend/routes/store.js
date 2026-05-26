/**
 * GenZPlug — Store Routes
 * GET  /api/store/products        - list/search products
 * GET  /api/store/products/:id    - single product
 * POST /api/store/products        - create product (creator)
 * PUT  /api/store/products/:id    - update product
 * DELETE /api/store/products/:id  - delete product
 * POST /api/store/checkout        - create Stripe payment intent
 * POST /api/store/webhook         - Stripe webhook
 * GET  /api/store/orders          - buyer's orders
 * GET  /api/store/orders/:id      - single order
 * GET  /api/store/sales           - seller's sales
 * POST /api/store/tip             - tip a creator
 * POST /api/store/subscribe/:creatorId - subscribe to creator
 * GET  /api/store/earnings        - creator earnings summary
 */

const router  = require("express").Router();
const stripe  = require("stripe")(process.env.STRIPE_SECRET_KEY);
const { body } = require("express-validator");
const { Product, Order, Tip, Subscription } = require("../models/Store");
const { Notification } = require("../models/Notification");
const User    = require("../models/User");
const { AppError } = require("../middleware/errorHandler");
const { requireCreator } = require("../middleware/auth");
const { emitToUser } = require("../socket");

const PLATFORM_FEE = 0.10; // 10%

// ─── GET /products ────────────────────────────────────────────────────────────
router.get("/products", async (req, res, next) => {
  try {
    const { q, category, seller, sort = "-totalSold", page = 1, limit = 24 } = req.query;
    const filter = { status: "active" };
    if (q)        filter.$text = { $search: q };
    if (category) filter.category = category;
    if (seller)   filter.seller = seller;

    const products = await Product.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("seller", "displayName username avatar isVerified");

    const total = await Product.countDocuments(filter);
    res.json({ success: true, products, total, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /products/:id ────────────────────────────────────────────────────────
router.get("/products/:id", async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate("seller", "displayName username avatar isVerified stats");
    if (!product) throw new AppError("Product not found", 404);
    res.json({ success: true, product });
  } catch (err) { next(err); }
});

// ─── POST /products ───────────────────────────────────────────────────────────
router.post("/products", requireCreator, [
  body("name").trim().isLength({ min: 2, max: 200 }),
  body("price").isFloat({ min: 0.01 }),
  body("category").isIn(["clothing","accessories","digital","art","music","other"]),
], async (req, res, next) => {
  try {
    const { name, description, price, category, images, variants, tags, isDigital } = req.body;

    // Create Stripe product + price
    let stripePriceId, stripeProductId;
    try {
      const stripeProduct = await stripe.products.create({
        name,
        description: description?.slice(0, 500),
        images:      images?.slice(0, 1),
        metadata:    { sellerId: req.user._id.toString(), platform: "genzplug" },
      });
      const stripePrice = await stripe.prices.create({
        product:     stripeProduct.id,
        unit_amount: Math.round(price * 100),
        currency:    "usd",
      });
      stripePriceId   = stripePrice.id;
      stripeProductId = stripeProduct.id;
    } catch (e) {
      console.warn("Stripe product create failed:", e.message);
    }

    const product = await Product.create({
      seller: req.user._id,
      name, description, price, category, images,
      variants: variants || [],
      tags:     tags || [],
      isDigital: isDigital || false,
      status:   "active",
      stripePriceId, stripeProductId,
    });

    await product.populate("seller", "displayName username avatar");
    res.status(201).json({ success: true, product });
  } catch (err) { next(err); }
});

// ─── PUT /products/:id ────────────────────────────────────────────────────────
router.put("/products/:id", async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError("Product not found", 404);
    if (product.seller.toString() !== req.user._id.toString()) throw new AppError("Not authorized", 403);

    const allowed = ["name","description","price","images","variants","tags","status"];
    allowed.forEach(f => { if (req.body[f] !== undefined) product[f] = req.body[f]; });
    await product.save();
    res.json({ success: true, product });
  } catch (err) { next(err); }
});

// ─── DELETE /products/:id ─────────────────────────────────────────────────────
router.delete("/products/:id", async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    if (!product) throw new AppError("Product not found", 404);
    if (product.seller.toString() !== req.user._id.toString() && req.user.role !== "admin") {
      throw new AppError("Not authorized", 403);
    }
    await product.deleteOne();
    res.json({ success: true, message: "Product deleted" });
  } catch (err) { next(err); }
});

// ─── POST /checkout ───────────────────────────────────────────────────────────
router.post("/checkout", [
  body("items").isArray({ min: 1 }),
  body("shippingAddress").optional().isObject(),
], async (req, res, next) => {
  try {
    const { items, shippingAddress } = req.body;

    // Fetch products
    const productIds = items.map(i => i.productId);
    const products   = await Product.find({ _id: { $in: productIds }, status: "active" })
      .populate("seller", "_id stripeAccountId");

    if (products.length !== items.length) throw new AppError("One or more products not found", 404);

    // Build order items
    const orderItems = items.map(item => {
      const product = products.find(p => p._id.toString() === item.productId);
      const variant  = product.variants.find(v => v._id.toString() === item.variantId) || null;
      const price    = variant?.price ?? product.price;
      return {
        product:  product._id,
        seller:   product.seller._id,
        name:     product.name,
        variant:  variant?.name,
        price,
        quantity: item.quantity,
        subtotal: price * item.quantity,
      };
    });

    const subtotal = orderItems.reduce((s, i) => s + i.subtotal, 0);
    const tax      = subtotal * 0.0875; // 8.75% tax
    const shipping = orderItems.some(i => !products.find(p => p._id.toString() === i.product.toString())?.isDigital) ? 5.99 : 0;
    const total    = subtotal + tax + shipping;

    // Create Stripe Payment Intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount:   Math.round(total * 100),
      currency: "usd",
      metadata: {
        userId:    req.user._id.toString(),
        platform:  "genzplug",
        itemCount: items.length,
      },
      automatic_payment_methods: { enabled: true },
    });

    // Create order in pending state
    const order = await Order.create({
      buyer:           req.user._id,
      items:           orderItems,
      subtotal,
      tax,
      shipping,
      total,
      shippingAddress: shippingAddress || {},
      stripePaymentIntentId: paymentIntent.id,
    });

    res.json({
      success: true,
      clientSecret: paymentIntent.client_secret,
      orderId:      order._id,
      total,
    });
  } catch (err) { next(err); }
});

// ─── POST /webhook (Stripe) ───────────────────────────────────────────────────
router.post("/webhook", require("express").raw({ type: "application/json" }), async (req, res) => {
  const sig = req.headers["stripe-signature"];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("Stripe webhook signature failed:", err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const pi    = event.data.object;
        const order = await Order.findOne({ stripePaymentIntentId: pi.id });
        if (!order) break;

        order.status          = "paid";
        order.stripeReceiptUrl = pi.charges?.data?.[0]?.receipt_url;
        await order.save();

        // Update product stats + creator earnings (per seller)
        const sellerUpdates = {};
        for (const item of order.items) {
          const sid  = item.seller.toString();
          const earn = item.subtotal * (1 - PLATFORM_FEE);
          if (!sellerUpdates[sid]) sellerUpdates[sid] = { sold: 0, revenue: 0, earnings: 0 };
          sellerUpdates[sid].sold    += item.quantity;
          sellerUpdates[sid].revenue += item.subtotal;
          sellerUpdates[sid].earnings+= earn;
          await Product.findByIdAndUpdate(item.product, { $inc: { totalSold: item.quantity, totalRevenue: item.subtotal } });
        }

        for (const [sid, data] of Object.entries(sellerUpdates)) {
          await User.findByIdAndUpdate(sid, { $inc: { "stats.totalEarnings": data.earnings } });
          const notif = await Notification.create({
            recipient: sid,
            type:      "sale",
            title:     "You made a sale! 🎉",
            body:      `+$${data.earnings.toFixed(2)} earned`,
          });
          emitToUser(sid, "notification", notif);
        }

        // Notify buyer
        const buyerNotif = await Notification.create({
          recipient: order.buyer,
          type:      "purchase",
          title:     "Order confirmed!",
          body:      `Your order of ${order.items.length} item(s) is confirmed.`,
          link:      `/orders/${order._id}`,
        });
        emitToUser(order.buyer.toString(), "notification", buyerNotif);
        break;
      }

      case "payment_intent.payment_failed": {
        const pi    = event.data.object;
        const order = await Order.findOne({ stripePaymentIntentId: pi.id });
        if (order) { order.status = "cancelled"; await order.save(); }
        break;
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error("Webhook handler error:", err);
    res.json({ received: true }); // Always ack to Stripe
  }
});

// ─── GET /orders ──────────────────────────────────────────────────────────────
router.get("/orders", async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const filter = { buyer: req.user._id };
    if (status) filter.status = status;
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("items.product", "name images")
      .populate("items.seller", "displayName username avatar");
    res.json({ success: true, orders, page: +page });
  } catch (err) { next(err); }
});

// ─── GET /sales ───────────────────────────────────────────────────────────────
router.get("/sales", requireCreator, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const orders = await Order.find({ "items.seller": req.user._id, status: { $ne: "pending" } })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(+limit)
      .populate("buyer", "displayName username avatar");

    const totalEarnings = orders.reduce((s, o) =>
      s + o.items.filter(i => i.seller.toString() === req.user._id.toString())
              .reduce((ss, i) => ss + i.subtotal * (1 - PLATFORM_FEE), 0), 0);

    res.json({ success: true, orders, totalEarnings, page: +page });
  } catch (err) { next(err); }
});

// ─── POST /tip ────────────────────────────────────────────────────────────────
router.post("/tip", [
  body("toUserId").notEmpty(),
  body("amount").isFloat({ min: 0.5 }),
], async (req, res, next) => {
  try {
    const { toUserId, amount, message, postId } = req.body;
    const creator = await User.findById(toUserId);
    if (!creator) throw new AppError("Creator not found", 404);
    if (creator._id.toString() === req.user._id.toString()) throw new AppError("Cannot tip yourself", 400);

    const platformFee    = amount * PLATFORM_FEE;
    const creatorEarning = amount - platformFee;

    // Create Stripe Payment Intent
    const pi = await stripe.paymentIntents.create({
      amount:   Math.round(amount * 100),
      currency: "usd",
      metadata: { type: "tip", from: req.user._id.toString(), to: toUserId },
    });

    const tip = await Tip.create({
      from: req.user._id,
      to:   toUserId,
      amount,
      message: message?.slice(0, 280),
      postId:  postId || null,
      stripePaymentIntentId: pi.id,
      platformFee,
      creatorEarning,
    });

    // Notify creator
    const notif = await Notification.create({
      recipient: toUserId,
      sender:    req.user._id,
      type:      "tip",
      title:     `${req.user.displayName} sent you a $${amount.toFixed(2)} tip! 💰`,
      body:      message || "",
    });
    emitToUser(toUserId, "notification", notif);

    res.json({ success: true, tip, clientSecret: pi.client_secret });
  } catch (err) { next(err); }
});

// ─── GET /earnings ────────────────────────────────────────────────────────────
router.get("/earnings", requireCreator, async (req, res, next) => {
  try {
    const [tips, subs, user] = await Promise.all([
      Tip.find({ to: req.user._id }).sort({ createdAt: -1 }).limit(20).populate("from", "displayName avatar"),
      Subscription.find({ creator: req.user._id, status: "active" }).populate("subscriber", "displayName avatar"),
      User.findById(req.user._id),
    ]);

    const tipTotal = tips.reduce((s, t) => s + t.creatorEarning, 0);
    const subTotal = subs.reduce((s, sub) => s + sub.price * (1 - PLATFORM_FEE), 0);

    res.json({
      success: true,
      summary: {
        tips:           tipTotal,
        subscriptions:  subTotal,
        merch:          user.stats.totalEarnings - tipTotal - subTotal,
        total:          user.stats.totalEarnings,
      },
      recentTips: tips,
      activeSubscriptions: subs,
    });
  } catch (err) { next(err); }
});

module.exports = router;
