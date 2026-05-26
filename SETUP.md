# GenZPlug — Complete Setup Guide
## GitHub + Vercel (Frontend) + Railway (Backend) + MongoDB Atlas

---

## What You're Deploying

```
GitHub Repo
├── frontend/   → Vercel (Next.js, free tier works great)
├── backend/    → Railway (Node.js + Socket.io, ~$5/mo)
└── nginx/      → optional (Railway handles routing)

External services:
├── MongoDB Atlas    (free 512MB tier to start)
├── Stripe           (test mode = free)
├── AWS S3           (pay per use, ~$0.02/GB)
└── SendGrid         (free 100 emails/day)
```

---

## STEP 1 — Prerequisites (5 min)

Install these if you don't have them:

```bash
# Check Node.js version (need 18+)
node --version

# Install GitHub CLI
# Mac:
brew install gh
# Windows: https://cli.github.com/

# Install Railway CLI
npm install -g @railway/cli

# Verify
gh --version
railway --version
```

---

## STEP 2 — Extract & Prepare Project (2 min)

```bash
# 1. Unzip the downloaded file
unzip genzplug-final.zip
cd genzplug-final

# 2. Rename if you want
mv genzplug-final my-genzplug   # optional

# 3. Verify structure
ls
# Should show: backend/  frontend/  nginx/  docker-compose.yml  deploy.sh  README.md
```

---

## STEP 3 — MongoDB Atlas (Free Database) (5 min)

1. Go to **https://cloud.mongodb.com** → Create account (free)
2. Create a **free M0 cluster** (512MB, perfect for dev)
3. Choose **AWS** → **us-east-1** (same region as Railway)
4. Set up database user:
   - Username: `genzplug`
   - Password: click **Autogenerate** → **Copy** and save it
5. Under **Network Access** → **Add IP Address** → **Allow Access from Anywhere** (`0.0.0.0/0`)
6. Click **Connect** → **Drivers** → Copy connection string:
   ```
   mongodb+srv://genzplug:<password>@cluster0.xxxxx.mongodb.net/genzplug?retryWrites=true&w=majority
   ```
   Replace `<password>` with your actual password.

**Save this — you'll need it in Step 6.**

---

## STEP 4 — Create GitHub Repository (3 min)

```bash
cd genzplug-final   # or whatever you named it

# Login to GitHub CLI
gh auth login
# Choose: GitHub.com → HTTPS → Login with browser

# Create repo (change visibility as you like)
gh repo create genzplug \
  --public \
  --description "GenZPlug - Social Gaming Creator Platform" \
  --source=. \
  --push

# Or for private:
gh repo create genzplug --private --source=. --push
```

**That's it — your code is on GitHub!**
Check: `https://github.com/YOUR_USERNAME/genzplug`

---

## STEP 5 — Deploy Backend to Railway (10 min)

Railway is perfect for Node.js + Socket.io (Vercel doesn't support WebSockets).

```bash
# Login to Railway
railway login
# Opens browser → Authorize

# Create new project
railway init
# Name it: genzplug-backend
# Select: Empty project

# Link to your repo (optional — Railway can auto-deploy from GitHub)
railway link
```

### In the Railway Dashboard (https://railway.app):

1. **New Project** → **Deploy from GitHub repo** → Select `genzplug`
2. **Add Service** → **GitHub Repo** → Select `genzplug` → Set **Root Directory** to `backend`
3. Under **Settings** → **Deploy** → set:
   - Start Command: `node server.js`
   - Watch Paths: `backend/**`

4. **Add another service** → **Database** → **Add MongoDB** (Railway managed) OR use Atlas URI from Step 3

5. **Add Redis** → **New Service** → **Database** → **Redis**

### Set Environment Variables in Railway:

Click your backend service → **Variables** → **Add Variable**:

```env
NODE_ENV=production
PORT=5000

# MongoDB (paste your Atlas URI)
MONGODB_URI=mongodb+srv://genzplug:PASSWORD@cluster0.xxxxx.mongodb.net/genzplug?retryWrites=true&w=majority

# JWT (generate strong random strings)
JWT_SECRET=paste_64_random_chars_here_openssl_rand_hex_32
JWT_REFRESH_SECRET=paste_another_64_random_chars_here

# Stripe (get from https://dashboard.stripe.com/test/apikeys)
STRIPE_SECRET_KEY=sk_test_your_key_here
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret

# AWS S3 (or skip for now — uploads won't work but everything else will)
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=us-east-1
AWS_S3_BUCKET=genzplug-media

# Email (get free API key from sendgrid.com)
SENDGRID_API_KEY=SG.your_key_here

# Frontend URL (fill in after Vercel deploy in Step 6)
CLIENT_URL=https://your-vercel-app.vercel.app
```

**Generate strong JWT secrets:**
```bash
# Run this and paste the output:
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

6. Railway will auto-deploy. Watch logs → look for:
   ```
   🚀  GenZPlug server running on port 5000
   ✅  MongoDB connected
   ```

7. **Get your Railway URL**: Settings → Domains → Generate Domain
   - Looks like: `genzplug-backend.up.railway.app`
   - **Save this URL** — you need it for Vercel.

---

## STEP 6 — Deploy Frontend to Vercel (5 min)

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login
# Opens browser → Continue with GitHub

# From the project root:
cd frontend
vercel

# Follow prompts:
# Set up and deploy? Y
# Which scope? (your username)
# Link to existing project? N
# Project name: genzplug
# Framework: Next.js (auto-detected)
# Build command: npm run build (default)
# Output dir: .next (default)
# Override settings? N
```

**Or deploy via Vercel Dashboard (easier):**

1. Go to **https://vercel.com/new**
2. **Import Git Repository** → Select `genzplug`
3. **Root Directory** → change to `frontend`
4. **Framework Preset**: Next.js (auto-detected)

### Set Environment Variables in Vercel:

In Vercel project → **Settings** → **Environment Variables**:

```env
NEXT_PUBLIC_API_URL=https://your-railway-app.up.railway.app
NEXT_PUBLIC_SOCKET_URL=https://your-railway-app.up.railway.app
NEXT_PUBLIC_STRIPE_KEY=pk_test_your_publishable_key_here

# Optional (for WebRTC TURN server)
NEXT_PUBLIC_TURN_URL=turn:your-turn-server.com:3478
NEXT_PUBLIC_TURN_USER=username
NEXT_PUBLIC_TURN_CRED=credential

# Optional (Google Analytics)
NEXT_PUBLIC_GA_ID=G-XXXXXXXXXX
```

5. Click **Deploy** → Wait ~2 min
6. **Get your Vercel URL**: `https://genzplug.vercel.app` (or custom domain)

---

## STEP 7 — Connect Frontend ↔ Backend (2 min)

1. Copy your Vercel URL (e.g. `https://genzplug.vercel.app`)
2. Go back to **Railway** → your backend service → **Variables**
3. Update:
   ```
   CLIENT_URL=https://genzplug.vercel.app
   ```
4. Railway auto-redeploys. Done!

---

## STEP 8 — Seed the Database (1 min)

```bash
cd backend

# Copy env file
cp .env.example .env
# Edit .env and paste your MONGODB_URI

# Install dependencies
npm install

# Run seeder (creates 10 users, 5 servers, sample posts & products)
node scripts/seed.js --wipe

# You'll see:
# ✅  MongoDB connected
# 👤  Creating users...
# ...
# 🎉  Seed complete!
#
# 🔑  Admin login:
#    Email:    alex@genzplug.com
#    Password: Password123!
```

---

## STEP 9 — Set Up Stripe Webhooks (5 min)

For the store checkout to work in production:

```bash
# Install Stripe CLI
# Mac:
brew install stripe/stripe-cli/stripe

# Login
stripe login

# Forward webhooks to your Railway backend
stripe listen --forward-to https://your-railway-app.up.railway.app/api/store/webhook

# Copy the webhook signing secret (whsec_xxxxx)
# Add it to Railway env vars as STRIPE_WEBHOOK_SECRET
```

Or in **Stripe Dashboard** → **Webhooks** → **Add Endpoint**:
- URL: `https://your-railway-app.up.railway.app/api/store/webhook`
- Events: `payment_intent.succeeded`, `payment_intent.payment_failed`

---

## STEP 10 — Add Custom Domain (Optional)

### Vercel custom domain:
1. Vercel → Project → **Settings** → **Domains**
2. Add `genzplug.com` (or whatever you own)
3. Add DNS records at your domain registrar:
   ```
   Type: CNAME
   Name: www
   Value: cname.vercel-dns.com
   
   Type: A
   Name: @
   Value: 76.76.21.21
   ```

### Railway custom domain:
1. Railway → Backend Service → **Settings** → **Domains**
2. Add `api.genzplug.com`
3. Add DNS record:
   ```
   Type: CNAME
   Name: api
   Value: your-railway-app.up.railway.app
   ```
4. Update `CLIENT_URL` in Railway to `https://genzplug.com`
5. Update `NEXT_PUBLIC_API_URL` in Vercel to `https://api.genzplug.com`

---

## STEP 11 — Set Up GitHub Actions CI/CD (Optional)

Auto-deploy on every push to `main`:

1. Go to your GitHub repo → **Settings** → **Secrets and variables** → **Actions**
2. Add these secrets:
   ```
   EC2_HOST          your-server-ip (if using EC2)
   EC2_USER          ubuntu
   EC2_SSH_KEY       contents of your .pem file
   SLACK_WEBHOOK_URL https://hooks.slack.com/... (optional)
   NEXT_PUBLIC_API_URL https://api.genzplug.com
   NEXT_PUBLIC_SOCKET_URL https://api.genzplug.com
   STRIPE_PUBLISHABLE_KEY pk_live_...
   ```

Vercel and Railway auto-deploy from GitHub — the CI/CD pipeline in `.github/workflows/ci-cd.yml` handles testing and Docker builds.

---

## STEP 12 — AWS S3 for File Uploads (Optional)

Skip this initially — the app works without it (no avatar/media uploads).

When ready:
1. Go to **https://s3.console.aws.amazon.com**
2. Create bucket: `genzplug-media`
3. **Block public access**: OFF (we use pre-signed URLs)
4. **CORS configuration**:
   ```json
   [
     {
       "AllowedHeaders": ["*"],
       "AllowedMethods": ["GET", "PUT", "POST", "DELETE"],
       "AllowedOrigins": ["https://genzplug.vercel.app"],
       "ExposeHeaders": ["ETag"]
     }
   ]
   ```
5. Create IAM user with `AmazonS3FullAccess` → generate Access Keys
6. Add to Railway env vars: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_BUCKET`

---

## Quick Verification Checklist

After deploy, test these:

```bash
# 1. API health check
curl https://your-railway-app.up.railway.app/health
# Expected: {"status":"ok","version":"2.0.0",...}

# 2. Register a user
curl -X POST https://your-railway-app.up.railway.app/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"testuser","email":"test@example.com","password":"Password123!","displayName":"Test User"}'
# Expected: {"success":true,"user":{...},"accessToken":"..."}

# 3. Frontend loads
open https://genzplug.vercel.app
# Should show the GenZPlug landing page

# 4. Login with seeded admin
# Email: alex@genzplug.com  Password: Password123!
```

---

## Estimated Monthly Costs

| Service       | Plan            | Cost      |
|---------------|-----------------|-----------|
| Vercel        | Hobby (free)    | $0/mo     |
| Railway       | Starter         | ~$5/mo    |
| MongoDB Atlas | M0 (free)       | $0/mo     |
| Stripe        | Pay per use     | 2.9% + 30¢|
| AWS S3        | Pay per use     | ~$1-5/mo  |
| SendGrid      | Free (100/day)  | $0/mo     |
| **Total**     |                 | **~$5-10/mo** |

---

## Useful Commands

```bash
# View Railway logs
railway logs

# Redeploy backend
railway up

# Run tests
cd backend && npm test

# Local development
cd backend  && npm run dev   # http://localhost:5000
cd frontend && npm run dev   # http://localhost:3000

# Add new user as admin (run in backend directory)
node -e "
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await User.findOneAndUpdate({email:'alex@genzplug.com'},{role:'admin',isCreator:true});
  console.log('Done'); process.exit();
});
"
```

---

## Troubleshooting

**CORS errors in browser**
→ Make sure `CLIENT_URL` in Railway matches your Vercel URL exactly (no trailing slash)

**Socket.io won't connect**
→ Railway doesn't support WebSockets on the free plan — upgrade to Starter ($5/mo)

**MongoDB connection fails**
→ Check that `0.0.0.0/0` is in Atlas Network Access → IP Whitelist

**Build fails on Vercel**
→ Make sure Root Directory is set to `frontend` in Vercel project settings

**Stripe webhooks not working**
→ Check `STRIPE_WEBHOOK_SECRET` matches the one in Stripe Dashboard → Webhooks

**Images not uploading**
→ Check S3 CORS config includes your Vercel domain, and IAM user has S3 permissions

---

## What's Live After Setup

✅ Landing page with signup/login  
✅ Social feed with infinite scroll  
✅ Discord-style servers with channels  
✅ Real-time direct messages  
✅ Watch parties with synced playback  
✅ In-browser multiplayer games  
✅ Creator studio with analytics  
✅ Merch store with Stripe checkout  
✅ Profile pages with achievements  
✅ Admin dashboard  
✅ Real-time notifications  
✅ AI recommendation feed  
✅ Digital collectibles system  

**You now have a production-ready social platform. Ship it. 🚀**
