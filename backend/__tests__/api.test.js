/**
 * GenZPlug — API Test Suite
 * Jest + Supertest
 * Run: npm test (from /backend)
 *
 * Tests: Auth · Users · Posts · Servers · Store
 */

const request  = require("supertest");
const mongoose = require("mongoose");
const bcrypt   = require("bcryptjs");
const { app }  = require("../server");
const User     = require("../models/User");
const { Post } = require("../models/Post");
const { Server, Channel } = require("../models/Server");
const { Product } = require("../models/Store");

// ─── Test DB setup ────────────────────────────────────────────────────────────
const MONGO_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/genzplug_test";

beforeAll(async () => {
  await mongoose.connect(MONGO_URI);
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
async function createUser(overrides = {}) {
  const password = await bcrypt.hash("Password123!", 12);
  return User.create({
    username:    "testuser" + Date.now(),
    email:       `test${Date.now()}@example.com`,
    displayName: "Test User",
    password,
    isVerified:  true,
    ...overrides,
  });
}

async function loginUser(email = "test@example.com", password = "Password123!") {
  return request(app)
    .post("/api/auth/login")
    .send({ email, password });
}

let adminToken, adminUser;
let userToken,  regularUser;

// ─── AUTH TESTS ───────────────────────────────────────────────────────────────
describe("🔐 Auth", () => {
  test("POST /register — creates new user", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        username:    "newplugger",
        email:       "newplugger@test.com",
        password:    "Password123!",
        displayName: "New Plugger",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.user.username).toBe("newplugger");
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.refreshToken).toBeTruthy();
    expect(res.body.user.password).toBeUndefined(); // never expose password
  });

  test("POST /register — rejects duplicate email", async () => {
    await request(app).post("/api/auth/register")
      .send({ username: "user2", email: "dup@test.com", password: "Password123!", displayName: "Dup" });
    const res = await request(app).post("/api/auth/register")
      .send({ username: "user3", email: "dup@test.com", password: "Password123!", displayName: "Dup2" });
    expect(res.status).toBe(409);
  });

  test("POST /register — rejects weak password", async () => {
    const res = await request(app).post("/api/auth/register")
      .send({ username: "weakpw", email: "weak@test.com", password: "123", displayName: "Weak" });
    expect(res.status).toBe(422);
  });

  test("POST /login — returns tokens", async () => {
    const user = await createUser({ email: "logintest@test.com" });
    regularUser = user;
    const res  = await request(app).post("/api/auth/login")
      .send({ email: "logintest@test.com", password: "Password123!" });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    userToken = res.body.accessToken;
  });

  test("POST /login — rejects wrong password", async () => {
    const res = await request(app).post("/api/auth/login")
      .send({ email: "logintest@test.com", password: "WrongPassword!" });
    expect(res.status).toBe(401);
  });

  test("POST /refresh — rotates access token", async () => {
    const login = await request(app).post("/api/auth/login")
      .send({ email: "logintest@test.com", password: "Password123!" });
    const res = await request(app).post("/api/auth/refresh")
      .send({ refreshToken: login.body.refreshToken });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.accessToken).not.toBe(login.body.accessToken); // different token
  });

  test("GET /me — returns current user with auth", async () => {
    const res = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user._id).toBeTruthy();
  });

  test("GET /me — returns 401 without auth", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });
});

// ─── USER TESTS ───────────────────────────────────────────────────────────────
describe("👤 Users", () => {
  let targetUser;

  beforeAll(async () => {
    targetUser = await createUser({ username: "targetuser", email: "target@test.com" });
    adminUser  = await createUser({ username: "adminuser", email: "admin@test.com", role: "admin" });
    const al   = await request(app).post("/api/auth/login").send({ email: "admin@test.com", password: "Password123!" });
    adminToken = al.body.accessToken;
  });

  test("GET /users/:id — returns public profile", async () => {
    const res = await request(app)
      .get(`/api/users/${targetUser._id}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe("targetuser");
    expect(res.body.user.password).toBeUndefined();
  });

  test("PUT /users/me — updates display name", async () => {
    const res = await request(app)
      .put("/api/users/me")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ displayName: "Updated Name" });
    expect(res.status).toBe(200);
    expect(res.body.user.displayName).toBe("Updated Name");
  });

  test("PUT /users/me — rejects taken username", async () => {
    const res = await request(app)
      .put("/api/users/me")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ username: "targetuser" }); // already taken
    expect(res.status).toBe(409);
  });

  test("POST /users/:id/follow — follows and unfollows", async () => {
    const follow = await request(app)
      .post(`/api/users/${targetUser._id}/follow`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(follow.status).toBe(200);
    expect(follow.body.following).toBe(true);

    const unfollow = await request(app)
      .post(`/api/users/${targetUser._id}/follow`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(unfollow.body.following).toBe(false);
  });
});

// ─── POSTS TESTS ──────────────────────────────────────────────────────────────
describe("📝 Posts", () => {
  let createdPostId;

  test("POST /posts — creates post", async () => {
    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ content: "Hello GenZPlug! 🚀", tags: ["test","hello"], visibility: "public" });

    expect(res.status).toBe(201);
    expect(res.body.post.content).toBe("Hello GenZPlug! 🚀");
    createdPostId = res.body.post._id;
  });

  test("POST /posts — rejects empty post", async () => {
    const res = await request(app)
      .post("/api/posts")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ content: "", tags: [] });
    expect(res.status).toBeGreaterThanOrEqual(400);
  });

  test("GET /posts/feed — returns paginated feed", async () => {
    const res = await request(app)
      .get("/api/posts/feed?page=1")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.posts)).toBe(true);
  });

  test("GET /posts/:id — returns single post", async () => {
    const res = await request(app)
      .get(`/api/posts/${createdPostId}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.post._id).toBe(createdPostId);
  });

  test("POST /posts/:id/like — toggles like", async () => {
    const like = await request(app)
      .post(`/api/posts/${createdPostId}/like`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(like.status).toBe(200);
    expect(like.body.liked).toBe(true);

    const unlike = await request(app)
      .post(`/api/posts/${createdPostId}/like`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(unlike.body.liked).toBe(false);
  });

  test("POST /posts/:id/comments — adds comment", async () => {
    const res = await request(app)
      .post(`/api/posts/${createdPostId}/comments`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ content: "Great post! 🔥" });
    expect(res.status).toBe(201);
    expect(res.body.comment.content).toBe("Great post! 🔥");
  });

  test("DELETE /posts/:id — deletes own post", async () => {
    const res = await request(app)
      .delete(`/api/posts/${createdPostId}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
  });

  test("GET /posts/trending — returns trending posts", async () => {
    const res = await request(app)
      .get("/api/posts/trending")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.posts)).toBe(true);
  });
});

// ─── SERVERS TESTS ────────────────────────────────────────────────────────────
describe("🖥️ Servers", () => {
  let serverId, inviteCode;

  test("POST /servers — creates server with default channels", async () => {
    const res = await request(app)
      .post("/api/servers")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Test Server", category: "Gaming", description: "A test server" });

    expect(res.status).toBe(201);
    expect(res.body.server.name).toBe("Test Server");
    expect(res.body.server.inviteCode).toBeTruthy();
    serverId   = res.body.server._id;
    inviteCode = res.body.server.inviteCode;
  });

  test("GET /servers — lists public servers", async () => {
    const res = await request(app)
      .get("/api/servers")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.servers)).toBe(true);
  });

  test("POST /servers/join/:code — joins by invite code", async () => {
    const user2    = await createUser({ email: "joiner@test.com" });
    const loginRes = await request(app).post("/api/auth/login")
      .send({ email: "joiner@test.com", password: "Password123!" });
    const token2 = loginRes.body.accessToken;

    const res = await request(app)
      .post(`/api/servers/join/${inviteCode}`)
      .set("Authorization", `Bearer ${token2}`);
    expect(res.status).toBe(200);
  });

  test("GET /servers/:id/channels — returns channels", async () => {
    const res = await request(app)
      .get(`/api/servers/${serverId}/channels`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.channels.length).toBeGreaterThan(0);
  });

  test("POST /servers/:id/channels — creates new channel", async () => {
    const res = await request(app)
      .post(`/api/servers/${serverId}/channels`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "new-channel", type: "text" });
    expect(res.status).toBe(201);
    expect(res.body.channel.name).toBe("new-channel");
  });

  test("DELETE /servers/:id — deletes server", async () => {
    const res = await request(app)
      .delete(`/api/servers/${serverId}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
  });
});

// ─── STORE TESTS ──────────────────────────────────────────────────────────────
describe("🛍️ Store", () => {
  let productId;

  beforeAll(async () => {
    // Make user a creator for product creation
    await User.findByIdAndUpdate(regularUser._id, { isCreator: true, role: "creator" });
  });

  test("POST /store/products — creates product", async () => {
    const res = await request(app)
      .post("/api/store/products")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        name:        "Test Hoodie",
        price:       49.99,
        category:    "clothing",
        description: "A test product",
      });
    expect(res.status).toBe(201);
    expect(res.body.product.name).toBe("Test Hoodie");
    productId = res.body.product._id;
  });

  test("GET /store/products — lists active products", async () => {
    const res = await request(app)
      .get("/api/store/products")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.products)).toBe(true);
  });

  test("GET /store/products/:id — returns product detail", async () => {
    const res = await request(app)
      .get(`/api/store/products/${productId}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.product.price).toBe(49.99);
  });

  test("PUT /store/products/:id — updates own product", async () => {
    const res = await request(app)
      .put(`/api/store/products/${productId}`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ name: "Updated Hoodie", price: 54.99 });
    expect(res.status).toBe(200);
    expect(res.body.product.price).toBe(54.99);
  });

  test("DELETE /store/products/:id — deletes own product", async () => {
    const res = await request(app)
      .delete(`/api/store/products/${productId}`)
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
  });
});

// ─── SEARCH TESTS ─────────────────────────────────────────────────────────────
describe("🔍 Search", () => {
  test("GET /search — returns results for all types", async () => {
    const res = await request(app)
      .get("/api/search?q=test&type=all")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.results).toBeDefined();
  });

  test("GET /search — rejects short query", async () => {
    const res = await request(app)
      .get("/api/search?q=a")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(400);
  });

  test("GET /search/trending-tags — returns tags", async () => {
    const res = await request(app)
      .get("/api/search/trending-tags")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.tags)).toBe(true);
  });
});

// ─── ADMIN TESTS ──────────────────────────────────────────────────────────────
describe("🛡️ Admin", () => {
  test("GET /admin/dashboard — accessible by admin", async () => {
    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.stats.totalUsers).toBeDefined();
  });

  test("GET /admin/dashboard — rejected for regular user", async () => {
    const res = await request(app)
      .get("/api/admin/dashboard")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  test("GET /admin/users — returns paginated user list", async () => {
    const res = await request(app)
      .get("/api/admin/users?page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.users)).toBe(true);
  });
});

// ─── NOTIFICATIONS TESTS ──────────────────────────────────────────────────────
describe("🔔 Notifications", () => {
  test("GET /notifications — returns list", async () => {
    const res = await request(app)
      .get("/api/notifications")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.notifications)).toBe(true);
  });

  test("PUT /notifications/read-all — marks all read", async () => {
    const res = await request(app)
      .put("/api/notifications/read-all")
      .set("Authorization", `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });
});
