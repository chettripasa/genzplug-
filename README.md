# ⚡ GenZPlug — Full-Stack Social + Gaming + Creator Platform

> Connect · Play · Create · Monetize

A production-grade hybrid social platform combining the best of **Facebook** (social feed), **Discord** (servers & channels), **Twitch** (watch parties), **Roblox** (in-browser games), and **Shopify** (creator merch store) — built for Gen Z.

---

## 📐 Architecture Overview

```
┌────────────────────────────────────────────────────────────┐
│                        Client Layer                        │
│  React (Next.js) SPA · Glassmorphism Dark UI · PWA-ready  │
└───────────────────────────┬────────────────────────────────┘
                            │ HTTPS / WSS
┌───────────────────────────▼────────────────────────────────┐
│                     Nginx Reverse Proxy                    │
│         SSL Termination · Rate Limiting · Gzip             │
└──────┬────────────────────────────────────────┬────────────┘
       │ REST API                                │ WebSocket
┌──────▼──────────────┐              ┌──────────▼───────────┐
│   Express API        │              │    Socket.io          │
│   12 route modules   │              │  / (global presence)  │
│   JWT + OAuth Auth   │              │  /watch (party sync)  │
│   Stripe Payments    │              │  /games (real-time)   │
└──────┬──────────────┘              └──────────────────────┘
       │
┌──────▼──────────────┐   ┌─────────────────────────────────┐
│     MongoDB          │   │          AWS S3                 │
│  11 collections      │   │  Image/Video/Audio Storage       │
│  Full-text indexes   │   │  Pre-signed Upload URLs          │
└─────────────────────┘   └─────────────────────────────────┘
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js >= 18
- MongoDB (local or Atlas)
- npm or yarn
- Stripe account (test mode)
- AWS S3 bucket (or use local mock)

### 1. Clone & Install

```bash
git clone https://github.com/yourorg/genzplug.git
cd genzplug

# Backend
cd backend && npm install

# Frontend
cd ../frontend && npm install
```

### 2. Configure Environment

```bash
cd backend
cp .env.example .env
# Fill in your MongoDB URI, JWT secrets, Stripe keys, etc.
```

**Minimum required for local dev:**
```env
NODE_ENV=development
PORT=5000
CLIENT_URL=http://localhost:3000
MONGODB_URI=mongodb://localhost:27017/genzplug
JWT_SECRET=any_long_random_string_32_chars_min
JWT_REFRESH_SECRET=another_long_random_string_here
```

### 3. Seed the Database

```bash
cd backend
node scripts/seed.js
# Creates: 10 users, 5 servers, 50 posts, sample products
```

### 4. Run Development Servers

```bash
# Terminal 1 — Backend
cd backend && npm run dev
# → http://localhost:5000

# Terminal 2 — Frontend
cd frontend && npm run dev
# → http://localhost:3000
```

---

## 🐳 Docker (Recommended for Production)

```bash
# Copy and configure env files
cp backend/.env.example backend/.env
# Edit backend/.env with production values

# Build & start all services
docker-compose up -d --build

# Check logs
docker-compose logs -f api
docker-compose logs -f frontend

# Stop
docker-compose down
```

Services started:
| Service  | Port  | Description                    |
|----------|-------|--------------------------------|
| mongo    | 27017 | MongoDB 7.0                    |
| redis    | 6379  | Redis 7.2 (caching)            |
| api      | 5000  | Express + Socket.io API        |
| frontend | 3000  | Next.js frontend               |
| nginx    | 80/443| Reverse proxy + SSL            |

---

## 🌐 Deployment (Cloud)

### Option A: Railway (Recommended — Fastest)

```bash
npm install -g @railway/cli
railway login
railway init
railway up

# Set environment variables
railway variables set NODE_ENV=production
railway variables set MONGODB_URI=<atlas-uri>
# ... add all other env vars
```

### Option B: AWS (EC2 + ECR)

```bash
# 1. Build and push Docker image
aws ecr create-repository --repository-name genzplug-api
docker build -t genzplug-api ./backend
docker tag genzplug-api:latest <aws-account>.dkr.ecr.us-east-1.amazonaws.com/genzplug-api:latest
docker push <aws-account>.dkr.ecr.us-east-1.amazonaws.com/genzplug-api:latest

# 2. Launch EC2 (t3.medium+) with the ECR image
# 3. Set up ALB with SSL certificate from ACM
# 4. Point your domain to the ALB DNS name
```

### Option C: Render

1. Connect GitHub repo to Render
2. Create Web Service: `backend/` directory, `npm start`
3. Add environment variables in Render dashboard
4. Create separate service for frontend

### SSL Setup (Let's Encrypt)

```bash
# On your server
sudo apt install certbot
sudo certbot certonly --standalone -d genzplug.com -d www.genzplug.com
# Certs land in /etc/letsencrypt/live/genzplug.com/
sudo cp /etc/letsencrypt/live/genzplug.com/fullchain.pem ./nginx/ssl/
sudo cp /etc/letsencrypt/live/genzplug.com/privkey.pem ./nginx/ssl/
```

---

## 📡 API Reference

**Base URL:** `https://api.genzplug.com/api`  
**Auth:** `Authorization: Bearer <accessToken>` (all routes except `/auth/register`, `/auth/login`)

### Authentication

| Method | Endpoint                    | Description               | Auth |
|--------|-----------------------------|---------------------------|------|
| POST   | `/auth/register`            | Create account            | ❌   |
| POST   | `/auth/login`               | Login → tokens            | ❌   |
| POST   | `/auth/google`              | Google OAuth              | ❌   |
| POST   | `/auth/apple`               | Apple Sign-In             | ❌   |
| POST   | `/auth/refresh`             | Rotate access token       | ❌   |
| POST   | `/auth/logout`              | Revoke refresh token      | ✅   |
| POST   | `/auth/forgot-password`     | Send reset email          | ❌   |
| POST   | `/auth/reset-password`      | Set new password          | ❌   |
| GET    | `/auth/verify-email/:token` | Verify email address      | ❌   |
| GET    | `/auth/me`                  | Current user              | ✅   |

**Register Request:**
```json
POST /auth/register
{
  "username":    "alexnova",
  "email":       "alex@example.com",
  "password":    "SecurePass123",
  "displayName": "Alex Nova"
}
```
**Register Response:**
```json
{
  "success": true,
  "user":    { "id": "...", "username": "alexnova", "level": 1, ... },
  "accessToken":  "eyJhbGci...",
  "refreshToken": "eyJhbGci..."
}
```

---

### Users

| Method | Endpoint                  | Description          |
|--------|---------------------------|----------------------|
| GET    | `/users/me`               | Own profile          |
| PUT    | `/users/me`               | Update profile       |
| GET    | `/users/:id`              | Public profile       |
| POST   | `/users/:id/follow`       | Follow / unfollow    |
| POST   | `/users/:id/block`        | Block user           |
| GET    | `/users/:id/followers`    | Follower list        |
| GET    | `/users/:id/following`    | Following list       |

---

### Posts & Feed

| Method | Endpoint                       | Description                    |
|--------|--------------------------------|--------------------------------|
| GET    | `/posts/feed`                  | Algorithm feed (paginated)     |
| GET    | `/posts/trending`              | Trending posts                 |
| GET    | `/posts/user/:userId`          | User's posts                   |
| GET    | `/posts/:id`                   | Single post                    |
| POST   | `/posts`                       | Create post                    |
| PUT    | `/posts/:id`                   | Edit post (author only)        |
| DELETE | `/posts/:id`                   | Delete post                    |
| POST   | `/posts/:id/like`              | Toggle like                    |
| POST   | `/posts/:id/save`              | Toggle save                    |
| POST   | `/posts/:id/share`             | Increment share count          |
| POST   | `/posts/:id/report`            | Report post                    |
| GET    | `/posts/:id/comments`          | Get comments                   |
| POST   | `/posts/:id/comments`          | Add comment                    |

**Create Post:**
```json
POST /posts
{
  "content":    "Just hit Diamond rank 💎",
  "visibility": "public",
  "tags":       ["gaming", "achievement"],
  "media": [
    { "type": "image", "url": "https://s3.../img.jpg", "width": 1920, "height": 1080 }
  ]
}
```

---

### Servers (Discord-style)

| Method | Endpoint                                     | Description          |
|--------|----------------------------------------------|----------------------|
| GET    | `/servers`                                   | Discover servers     |
| GET    | `/servers/me`                                | Joined servers       |
| GET    | `/servers/:id`                               | Server detail        |
| POST   | `/servers`                                   | Create server        |
| PUT    | `/servers/:id`                               | Update server        |
| DELETE | `/servers/:id`                               | Delete server        |
| POST   | `/servers/join/:inviteCode`                  | Join by invite       |
| POST   | `/servers/:id/leave`                         | Leave server         |
| GET    | `/servers/:id/members`                       | Member list          |
| POST   | `/servers/:id/kick/:userId`                  | Kick member          |
| POST   | `/servers/:id/ban/:userId`                   | Ban member           |
| GET    | `/servers/:id/channels`                      | Get channels         |
| POST   | `/servers/:id/channels`                      | Create channel       |
| GET    | `/servers/:id/channels/:cid/messages`        | Channel messages     |
| POST   | `/servers/:id/channels/:cid/messages`        | Send message         |
| DELETE | `/servers/:id/channels/:cid/messages/:mid`   | Delete message       |
| POST   | `/servers/:id/roles`                         | Create role          |
| PUT    | `/servers/:id/members/:uid/roles`            | Assign roles         |

---

### Real-time (Socket.io)

**Connect:**
```javascript
import { io } from "socket.io-client";
const socket = io("https://api.genzplug.com", {
  auth: { token: accessToken }
});
```

**Global Events (namespace `/`):**

| Event (emit)           | Payload                                 | Description               |
|------------------------|-----------------------------------------|---------------------------|
| `dm:send`              | `{ conversationId, content }`          | Send direct message       |
| `dm:typing`            | `{ conversationId, isTyping }`         | Typing indicator          |
| `dm:join`              | `{ conversationId }`                   | Join DM room              |
| `dm:read`              | `{ conversationId, messageIds }`       | Mark messages read        |
| `channel:join`         | `{ channelId }`                        | Join server channel       |
| `channel:typing`       | `{ channelId, isTyping }`              | Channel typing            |
| `notification:read`    | `{ notificationIds }`                  | Ack notifications         |
| `get:online_users`     | —                                       | Get online user IDs       |

| Event (on)             | Payload                                 | Description               |
|------------------------|-----------------------------------------|---------------------------|
| `dm:message`           | `{ conversationId, ...message }`       | New DM received           |
| `dm:typing`            | `{ userId, isTyping }`                 | Partner typing            |
| `dm:read_receipt`      | `{ userId, messageIds }`               | Messages read             |
| `channel:message`      | `{ ...message }`                       | New channel message       |
| `channel:message_deleted` | `{ messageId }`                     | Message deleted           |
| `channel:typing`       | `{ userId, displayName, isTyping }`    | Channel typing            |
| `notification`         | `{ ...notification }`                  | Real-time notification    |
| `user:online`          | `{ userId }`                           | User came online          |
| `user:offline`         | `{ userId, lastSeen }`                 | User went offline         |
| `account:banned`       | `{ reason }`                           | Account suspended         |
| `announcement`         | `{ title, body, link }`               | Platform announcement     |

**Watch Party (namespace `/watch`):**

```javascript
const watchSocket = io("https://api.genzplug.com/watch", { auth: { token } });
watchSocket.emit("watch:join", { partyId });
watchSocket.emit("watch:play",     { partyId, position });
watchSocket.emit("watch:pause",    { partyId, position });
watchSocket.emit("watch:seek",     { partyId, position });
watchSocket.emit("watch:reaction", { partyId, emoji });
watchSocket.emit("watch:chat",     { partyId, message });
watchSocket.on("watch:play",  ({ position, at }) => syncVideo(position));
watchSocket.on("watch:reaction", ({ emoji }) => showFloat(emoji));
```

**Games (namespace `/games`):**
```javascript
const gameSocket = io("https://api.genzplug.com/games", { auth: { token } });
gameSocket.emit("game:join",    { sessionId });
gameSocket.emit("game:ready",   { sessionId, ready: true });
gameSocket.emit("game:action",  { sessionId, action: "move", data: { x: 10, y: 20 } });
gameSocket.emit("game:end",     { sessionId, scores: { userId1: 100, userId2: 80 } });
```

---

### Store & Payments

| Method | Endpoint                       | Description                    |
|--------|--------------------------------|--------------------------------|
| GET    | `/store/products`              | List products (filterable)     |
| GET    | `/store/products/:id`          | Product detail                 |
| POST   | `/store/products`              | Create product (creator)       |
| PUT    | `/store/products/:id`          | Update product                 |
| DELETE | `/store/products/:id`          | Delete product                 |
| POST   | `/store/checkout`              | Create Stripe Payment Intent   |
| POST   | `/store/webhook`               | Stripe webhook handler         |
| GET    | `/store/orders`                | Buyer's orders                 |
| GET    | `/store/sales`                 | Creator's sales                |
| POST   | `/store/tip`                   | Tip a creator                  |
| GET    | `/store/earnings`              | Creator earnings summary       |

**Checkout Flow:**
```javascript
// 1. Create payment intent
const { clientSecret, orderId } = await api.post("/store/checkout", {
  items: [{ productId: "...", quantity: 1 }],
  shippingAddress: { ... }
});

// 2. Confirm with Stripe.js
const stripe = await loadStripe(process.env.NEXT_PUBLIC_STRIPE_KEY);
const { error } = await stripe.confirmPayment({
  elements,
  clientSecret,
  confirmParams: { return_url: `${window.location.origin}/order/${orderId}` }
});
// 3. Stripe webhook handles order fulfillment → /api/store/webhook
```

---

### Search & Discovery

| Method | Endpoint                | Description                  |
|--------|-------------------------|------------------------------|
| GET    | `/search?q=&type=`      | Search users/posts/servers   |
| GET    | `/search/trending-tags` | Trending hashtags (24h)      |

**Query params:** `?q=diamond&type=posts&page=1&limit=20`  
**Types:** `all`, `users`, `posts`, `servers`, `tags`

---

### Notifications

| Method | Endpoint                    | Description                |
|--------|-----------------------------|----------------------------|
| GET    | `/notifications`            | Get notifications          |
| PUT    | `/notifications/read-all`   | Mark all as read           |
| PUT    | `/notifications/:id/read`   | Mark one as read           |
| DELETE | `/notifications/clear`      | Delete all read            |

---

### Admin (admin/moderator role only)

| Method | Endpoint                    | Description                      |
|--------|-----------------------------|----------------------------------|
| GET    | `/admin/dashboard`          | Platform KPIs                    |
| GET    | `/admin/users`              | User list (searchable)           |
| GET    | `/admin/users/:id`          | User detail                      |
| PUT    | `/admin/users/:id`          | Edit user (role, verified, etc.) |
| POST   | `/admin/users/:id/ban`      | Ban user                         |
| POST   | `/admin/users/:id/unban`    | Unban user                       |
| POST   | `/admin/users/:id/warn`     | Send warning notification        |
| GET    | `/admin/reports`            | Pending reports                  |
| PUT    | `/admin/reports/:id`        | Action/dismiss report            |
| POST   | `/admin/posts/:id/hide`     | Hide post                        |
| POST   | `/admin/announce`           | Platform-wide announcement       |
| GET    | `/admin/content-stats`      | Content analytics                |
| GET    | `/admin/revenue-stats`      | Revenue analytics (admin only)   |

---

### File Uploads (AWS S3 Pre-signed)

```javascript
// 1. Get pre-signed URL
const { uploadUrl, publicUrl } = await api.post("/upload/presign", {
  filename:    "avatar.jpg",
  contentType: "image/jpeg",
  fileSize:    204800,
  context:     "avatar"   // "avatar" | "banner" | "post" | "product"
});

// 2. Upload directly to S3 (no size limit through our API)
await fetch(uploadUrl, {
  method:  "PUT",
  headers: { "Content-Type": "image/jpeg" },
  body:    file
});

// 3. Confirm upload (auto-updates avatar/banner if context set)
await api.post("/upload/confirm", { key, context: "avatar" });
```

---

## 🗄️ Database Collections

| Collection          | Documents (est.) | Key indexes                          |
|---------------------|-----------------|--------------------------------------|
| `users`             | 1M+             | username, email, text(username,bio)  |
| `posts`             | 10M+            | author+date, score, tags, text       |
| `comments`          | 50M+            | post+date, author                    |
| `reports`           | 100K+           | status, targetType                   |
| `servers`           | 500K+           | score, category, text                |
| `channels`          | 5M+             | server+position                      |
| `messages`          | 500M+           | channel+date, server+author          |
| `directmessages`    | 100M+           | participants, lastMessage.at         |
| `notifications`     | 1B+ (TTL 90d)   | recipient+read+date                  |
| `watchparties`      | 100K+           | status+public                        |
| `gamesessions`      | 1M+             | game+status                          |
| `leaderboardentries`| 10M+            | game+score, user+game+season unique  |
| `products`          | 10M+            | seller+status, totalSold, text       |
| `orders`            | 50M+            | buyer+date, items.seller+date        |
| `tips`              | 100M+           | to+date, from+date                   |
| `subscriptions`     | 10M+            | subscriber+creator unique, creator+status |

---

## 🔐 Security Checklist

- [x] JWT with short expiry (7d) + refresh token rotation
- [x] Refresh token stored hashed; max 5 concurrent sessions
- [x] bcryptjs password hashing (cost factor 12)
- [x] Rate limiting on all endpoints (global + per-route)
- [x] Helmet.js security headers
- [x] CORS restricted to CLIENT_URL
- [x] Input validation via express-validator on all POST/PUT
- [x] Stripe webhook signature verification
- [x] Pre-signed S3 URLs (direct upload, no server buffering)
- [x] Admin/moderator role guards on sensitive routes
- [x] Content report system → auto-hide threshold
- [x] Banned user check on every authenticated request
- [x] Socket.io authentication via JWT on connect
- [x] Notification TTL (90 days) to prevent DB bloat

---

## 🎮 Gamification System

| Action              | XP Gained |
|---------------------|-----------|
| Post created        | +5        |
| Post liked          | +2        |
| Comment received    | +3        |
| Follow received     | +5        |
| Game win            | +20–50    |
| Server milestone    | +50       |
| Daily login         | +10       |
| Sale made           | +25       |

**Level formula:** `level = floor(sqrt(xp / 100)) + 1`

---

## 🛠️ Tech Stack Summary

| Layer         | Technology                                          |
|---------------|-----------------------------------------------------|
| Frontend      | React 18, Next.js 14, Socket.io-client, Stripe.js  |
| Styling       | Inline CSS, Glassmorphism, Orbitron + Nunito fonts |
| Backend       | Node.js 20, Express 4, Socket.io 4                 |
| Database      | MongoDB 7 + Mongoose 8                             |
| Auth          | JWT (access+refresh), Google OAuth, Apple Sign-In  |
| Payments      | Stripe (Payment Intents, Webhooks, Subscriptions)  |
| Storage       | AWS S3 (pre-signed upload URLs)                    |
| Email         | Nodemailer + SendGrid SMTP                         |
| Realtime      | Socket.io (presence, DMs, watch sync, games)       |
| Proxy         | Nginx (SSL, rate limit, WebSocket upgrade)         |
| Container     | Docker + Docker Compose                            |
| CI/CD         | GitHub Actions → Docker Hub → EC2/Railway          |

---

## 📁 Project Structure

```
genzplug/
├── backend/
│   ├── server.js               ← Express app + Socket.io init
│   ├── package.json
│   ├── Dockerfile
│   ├── .env.example
│   ├── middleware/
│   │   ├── auth.js             ← JWT + OAuth guards
│   │   └── errorHandler.js     ← Centralized error handling
│   ├── models/
│   │   ├── User.js             ← User schema (gamification, social)
│   │   ├── Post.js             ← Post, Comment, Report
│   │   ├── Server.js           ← Server, Channel, Message, DM
│   │   ├── Store.js            ← Product, Order, Tip, Subscription
│   │   └── Notification.js     ← Notification, WatchParty, GameSession
│   ├── routes/
│   │   ├── auth.js             ← Register, login, OAuth, password reset
│   │   ├── users.js            ← Profile CRUD, follow, block
│   │   ├── posts.js            ← Feed algorithm, CRUD, likes, comments
│   │   ├── servers.js          ← Discord-style servers + channels
│   │   ├── store.js            ← Products, Stripe checkout, tips
│   │   ├── admin.js            ← Dashboard, moderation, analytics
│   │   └── combined.js         ← Messages, Notifs, Search, Watch, Games
│   ├── socket/
│   │   └── index.js            ← Socket.io (DMs, watch sync, games)
│   └── config/
│       └── mailer.js           ← Nodemailer + email templates
├── frontend/
│   └── GenZPlug.jsx            ← Complete React SPA (all screens)
├── nginx/
│   └── nginx.conf              ← Reverse proxy + WebSocket support
└── docker-compose.yml          ← Full local dev stack
```

---

## 🤝 Contributing

1. Fork the repo
2. Create a feature branch (`git checkout -b feat/watch-party-nft`)
3. Commit your changes (`git commit -m 'feat: add NFT collectibles to watch parties'`)
4. Push and open a PR

---

## 📜 License

MIT © 2025 GenZPlug. Built with ⚡ by the community.
#   g e n z p l u g -  
 