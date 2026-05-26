/**
 * GenZPlug — Database Seeder
 * Creates: users, servers, channels, posts, products, notifications
 *
 * Usage:
 *   node scripts/seed.js
 *   node scripts/seed.js --wipe   (drop all first)
 *   NODE_ENV=production node scripts/seed.js --confirm
 */

require("dotenv").config();
const mongoose   = require("mongoose");
const bcrypt     = require("bcryptjs");
const User       = require("../models/User");
const { Post, Comment } = require("../models/Post");
const { Server, Channel, Message } = require("../models/Server");
const { Product } = require("../models/Store");
const { Notification, LeaderboardEntry } = require("../models/Notification");

const WIPE    = process.argv.includes("--wipe");
const CONFIRM = process.argv.includes("--confirm");

if (process.env.NODE_ENV === "production" && !CONFIRM) {
  console.error("❌  Production seed requires --confirm flag. Aborting.");
  process.exit(1);
}

// ─── Sample data ──────────────────────────────────────────────────────────────
const USER_SEEDS = [
  { username:"alexnova",     displayName:"Alex Nova",      email:"alex@genzplug.com",     role:"admin",     isCreator:true,  level:42, xp:8750 },
  { username:"zenithkai",    displayName:"ZenithKai",      email:"zen@genzplug.com",      role:"creator",   isCreator:true,  level:38, xp:7200 },
  { username:"lunadrift",    displayName:"LunaDrift",      email:"luna@genzplug.com",     role:"creator",   isCreator:true,  level:35, xp:6100 },
  { username:"bytestorm",    displayName:"ByteStorm",      email:"byte@genzplug.com",     role:"user",      isCreator:false, level:28, xp:3900 },
  { username:"velvetpulse",  displayName:"VelvetPulse",    email:"velvet@genzplug.com",   role:"moderator", isCreator:true,  level:31, xp:4800 },
  { username:"neonprism",    displayName:"NeonPrism",      email:"neon@genzplug.com",     role:"user",      isCreator:false, level:22, xp:2400 },
  { username:"cyberwave",    displayName:"CyberWave",      email:"cyber@genzplug.com",    role:"creator",   isCreator:true,  level:29, xp:4200 },
  { username:"starlitecho",  displayName:"StarlitEcho",    email:"star@genzplug.com",     role:"user",      isCreator:false, level:18, xp:1600 },
  { username:"pixelrocket",  displayName:"PixelRocket",    email:"pixel@genzplug.com",    role:"user",      isCreator:false, level:25, xp:3100 },
  { username:"glitchhex",    displayName:"GlitchHex",      email:"glitch@genzplug.com",   role:"user",      isCreator:true,  level:33, xp:5400 },
];

const SERVER_SEEDS = [
  { name:"Gaming Hub",     description:"The ultimate gaming community on GenZPlug. From casual to competitive.",       category:"Gaming",       icon:"🎮", isPublic:true },
  { name:"Creator Lounge", description:"Where creators come to collab, share tips, and grow their audiences together.", category:"Creative",     icon:"🎨", isPublic:true },
  { name:"Tech Builders",  description:"Builders, hackers, and makers. Open source, AI, and everything in between.",   category:"Tech",         icon:"⚡", isPublic:true },
  { name:"Music Vibes",    description:"Daily beats, producer tips, song drops, and genre debates. All music welcome.",category:"Music",        icon:"🎵", isPublic:true },
  { name:"Anime Circle",   description:"Seasonal anime, manga recs, fan art, and spirited hot takes.",                 category:"Entertainment",icon:"✨", isPublic:true },
];

const POST_TEMPLATES = [
  { content:"Just hit Diamond rank this season! 3 weeks of grinding paid off 💎🎮", tags:["gaming","achievement","diamond"] },
  { content:"New collection drop tonight at 8PM EST 🔥 Limited to 200 pieces. Who's copping?", tags:["creator","merch","drop"] },
  { content:"Built a full AI chatbot in 48 hours for the hackathon. Ship it or skip it? 😤 Open sourcing tomorrow.", tags:["tech","coding","ai","hackathon"] },
  { content:"The GenZPlug watch party feature is genuinely insane. Watched a movie with 500 strangers and had the best night 😭", tags:["watchparty","community","vibes"] },
  { content:"Unpopular opinion: learning to draw is 10x more valuable than any coding bootcamp. Fight me.", tags:["creator","opinion","art"] },
  { content:"Finally set up my dream desk setup after 6 months of saving. Worth every penny. 🖥️🎧", tags:["setup","gaming","aesthetic"] },
  { content:"Streaming live in 30 mins — ranked grind, trash talk welcome. Join the server!", tags:["streaming","gaming","live"] },
  { content:"My music production journey: month 1 vs month 12. Never stop creating 🎹", tags:["music","creator","growth"] },
  { content:"Thread: 10 things I wish I knew before becoming a full-time creator 🧵", tags:["creator","tips","advice"] },
  { content:"GenZPlug community is honestly built different. Met 3 of my best friends here. 💙", tags:["community","genzplug","appreciation"] },
  { content:"New personal record: 100 push-ups, 5km run, shipped a feature, all before 9AM. Who else on that grind?", tags:["productivity","fitness","motivation"] },
  { content:"The servers feature feels like Discord but better? I said what I said.", tags:["genzplug","feedback","community"] },
  { content:"Anyone else notice the feed algorithm got WAY better this week? The recs are actually fire.", tags:["genzplug","algorithm","feedback"] },
  { content:"POV: You're a creator who just made your first $1000 online 🤑 The feeling is indescribable.", tags:["creator","milestone","money"] },
  { content:"Hot take: Gen Z is the most entrepreneurial generation in history. We don't wait for permission.", tags:["genz","entrepreneurship","opinion"] },
];

const PRODUCT_SEEDS = [
  { name:"GenZPlug Signature Hoodie",    price:59.99, category:"clothing",    description:"Premium heavyweight hoodie with embroidered logo. 400GSM cotton blend." },
  { name:"Neon Sticker Pack (50pcs)",    price:12.99, category:"accessories", description:"50 holographic stickers for your laptop, phone, and everywhere else." },
  { name:"Creator Cap — Black",          price:34.99, category:"accessories", description:"Structured 6-panel cap with embroidered GenZPlug wordmark." },
  { name:"Digital Art Bundle Vol.1",     price:24.99, category:"digital",     description:"50 high-res digital wallpapers in 4K. Instant download." },
  { name:"GZ Clear Phone Case",          price:19.99, category:"accessories", description:"Crystal clear MagSafe-compatible case for iPhone 14/15/16 series." },
  { name:"Limited Tee — Cyber Edition",  price:44.99, category:"clothing",    description:"Limited run of 200. Oversized fit, reactive neon print." },
  { name:"Gaming Mousepad XXL",          price:29.99, category:"accessories", description:"900×400mm extended mousepad with stitched edges. Non-slip base." },
  { name:"Creator Pack (Hoodie+Cap)",    price:84.99, category:"clothing",    description:"Bundle deal: Signature Hoodie + Creator Cap. Save $10." },
];

// ─── Main seeder ──────────────────────────────────────────────────────────────
async function seed() {
  console.log("🌱  GenZPlug Seeder starting...");

  await mongoose.connect(process.env.MONGODB_URI);
  console.log("✅  MongoDB connected");

  if (WIPE) {
    console.log("🗑️   Wiping collections...");
    await Promise.all([
      User.deleteMany({}), Post.deleteMany({}), Comment.deleteMany({}),
      Server.deleteMany({}), Channel.deleteMany({}), Message.deleteMany({}),
      Product.deleteMany({}), Notification.deleteMany({}), LeaderboardEntry.deleteMany({}),
    ]);
    console.log("✅  Collections wiped");
  }

  // ── 1. Users ──────────────────────────────────────────────────────────────
  console.log("👤  Creating users...");
  const passwordHash = await bcrypt.hash("Password123!", 12);
  const users = await User.insertMany(
    USER_SEEDS.map(u => ({
      ...u,
      password:   passwordHash,
      isVerified: true,
      isOnline:   Math.random() > 0.4,
      stats:      { totalPosts: 0, totalViews: Math.floor(Math.random() * 50000), totalLikes: Math.floor(Math.random() * 10000), totalEarnings: Math.random() > 0.6 ? Math.floor(Math.random() * 2000) : 0 },
      privacy:    { profilePublic: true, showOnlineStatus: true, allowDMs: "everyone" },
    }))
  );
  console.log(`   ✅  ${users.length} users created`);

  // Build social graph (randomised follow relationships)
  const followOps = [];
  for (let i = 0; i < users.length; i++) {
    for (let j = 0; j < users.length; j++) {
      if (i !== j && Math.random() > 0.5) {
        followOps.push({ updateOne: { filter: { _id: users[i]._id }, update: { $addToSet: { following: users[j]._id } } } });
        followOps.push({ updateOne: { filter: { _id: users[j]._id }, update: { $addToSet: { followers: users[i]._id } } } });
      }
    }
  }
  await User.bulkWrite(followOps);
  console.log("   ✅  Social graph built");

  // ── 2. Servers ────────────────────────────────────────────────────────────
  console.log("🖥️   Creating servers...");
  const servers = [];
  for (const [i, s] of SERVER_SEEDS.entries()) {
    const owner      = users[i % users.length];
    const memberList = users.filter((_, idx) => Math.random() > 0.3 || idx === i % users.length)
      .map(u => ({ user: u._id, roles: [] }));

    const server = await Server.create({
      ...s,
      owner:       owner._id,
      members:     memberList,
      memberCount: memberList.length,
      onlineCount: Math.floor(memberList.length * 0.3),
      score:       Math.random() * 20,
      tags:        s.name.toLowerCase().split(" "),
    });

    // Default channels
    const channels = await Channel.insertMany([
      { server: server._id, name: "general",       type: "text",         position: 0, category: "Text Channels" },
      { server: server._id, name: "announcements", type: "announcement", position: 1, category: "Text Channels" },
      { server: server._id, name: "off-topic",     type: "text",         position: 2, category: "Text Channels" },
      { server: server._id, name: "clips",         type: "text",         position: 3, category: "Text Channels" },
      { server: server._id, name: "Main Lounge",   type: "voice",        position: 4, category: "Voice Channels" },
      { server: server._id, name: "Gaming Room",   type: "voice",        position: 5, category: "Voice Channels" },
    ]);

    // Seed some messages into #general
    const genChannel = channels[0];
    const msgSeeds = [
      "Hey everyone, welcome to the server! 👋",
      "Anyone around for a game tonight?",
      "Just discovered this place, it's incredible 🔥",
      "Check out the pins for the community rules",
      "Who watched the stream last night? INSANE ending",
    ];
    const msgs = await Message.insertMany(
      msgSeeds.map((content, idx) => ({
        channel: genChannel._id,
        server:  server._id,
        author:  users[idx % users.length]._id,
        content,
      }))
    );
    if (msgs.length > 0) {
      await Channel.findByIdAndUpdate(genChannel._id, {
        lastMessage: { content: msgs[msgs.length - 1].content, author: msgs[msgs.length - 1].author, at: new Date() },
      });
    }

    servers.push(server);
  }
  console.log(`   ✅  ${servers.length} servers + channels + messages created`);

  // ── 3. Posts ──────────────────────────────────────────────────────────────
  console.log("📝  Creating posts...");
  const posts = [];
  for (let i = 0; i < POST_TEMPLATES.length; i++) {
    const author = users[i % users.length];
    const likers = users.filter(() => Math.random() > 0.4).map(u => u._id);
    const savers = users.filter(() => Math.random() > 0.7).map(u => u._id);
    const shares = Math.floor(Math.random() * 400);
    const views  = Math.floor(Math.random() * 20000) + 500;

    const ageHours   = Math.random() * 48;
    const engagement = likers.length + (Math.floor(Math.random() * 50)) * 2 + shares * 3 + views * 0.1;
    const decay      = Math.pow(ageHours + 2, 1.5);
    const score      = engagement / decay;

    const post = await Post.create({
      author:     author._id,
      content:    POST_TEMPLATES[i].content,
      tags:       POST_TEMPLATES[i].tags,
      likes:      likers,
      saves:      savers,
      shares,
      views,
      score,
      commentCount: Math.floor(Math.random() * 100),
      visibility: "public",
      createdAt:  new Date(Date.now() - ageHours * 3600_000),
    });

    // Seed 3–8 comments per post
    const commentCount = Math.floor(Math.random() * 6) + 3;
    const commentTexts = [
      "This is so real 🔥",
      "No way, same happened to me last week",
      "Literally me fr",
      "Let's gooo!! 🚀",
      "W post, absolutely W",
      "How long did this take?",
      "Need this in my life immediately",
      "Diamond is a grind, respect 💪",
    ];
    await Comment.insertMany(
      Array.from({ length: commentCount }, (_, ci) => ({
        post:    post._id,
        author:  users[ci % users.length]._id,
        content: commentTexts[ci % commentTexts.length],
      }))
    );

    posts.push(post);
    await User.findByIdAndUpdate(author._id, { $inc: { "stats.totalPosts": 1 } });
  }
  console.log(`   ✅  ${posts.length} posts + comments created`);

  // ── 4. Products ───────────────────────────────────────────────────────────
  console.log("🛍️   Creating products...");
  const creators = users.filter(u => u.isCreator);
  const products = await Product.insertMany(
    PRODUCT_SEEDS.map((p, i) => ({
      ...p,
      seller:    creators[i % creators.length]._id,
      status:    "active",
      totalSold: Math.floor(Math.random() * 5000),
      rating:    parseFloat((4.5 + Math.random() * 0.5).toFixed(1)),
      ratingCount: Math.floor(Math.random() * 500) + 10,
    }))
  );
  console.log(`   ✅  ${products.length} products created`);

  // ── 5. Notifications ──────────────────────────────────────────────────────
  console.log("🔔  Creating notifications...");
  const adminUser = users[0];
  await Notification.insertMany([
    { recipient: adminUser._id, type: "system",   title: "Welcome to GenZPlug! 🚀", body: "Your account is ready. Start exploring servers, playing games, and creating content!" },
    { recipient: adminUser._id, type: "follow",   title: "ZenithKai followed you",   sender: users[1]._id },
    { recipient: adminUser._id, type: "like",     title: "LunaDrift liked your post", sender: users[2]._id },
    { recipient: adminUser._id, type: "tip",      title: "You received a $5.00 tip!", body: "From ByteStorm — keep creating! 🔥" },
    { recipient: adminUser._id, type: "achievement", title: "Achievement Unlocked: Diamond Rank 💎", body: "You reached Diamond rank in Neon Clash!" },
  ]);

  // ── 6. Leaderboard ────────────────────────────────────────────────────────
  console.log("🏆  Creating leaderboard entries...");
  const games = ["neon-clash","pixel-rush","orbit-wars","word-duel","math-blitz"];
  const lbEntries = [];
  for (const user of users) {
    for (const game of games) {
      if (Math.random() > 0.3) {
        lbEntries.push({
          user:   user._id,
          game,
          score:  Math.floor(Math.random() * 50000) + 1000,
          wins:   Math.floor(Math.random() * 100),
          losses: Math.floor(Math.random() * 50),
          season: "2025-S1",
        });
      }
    }
  }
  await LeaderboardEntry.insertMany(lbEntries);
  console.log(`   ✅  ${lbEntries.length} leaderboard entries created`);

  // ─── Summary ─────────────────────────────────────────────────────────────
  console.log("\n🎉  Seed complete!");
  console.log("─".repeat(50));
  console.log(`👤  Users:          ${users.length}`);
  console.log(`🖥️   Servers:        ${servers.length}`);
  console.log(`📝  Posts:          ${posts.length}`);
  console.log(`🛍️   Products:       ${products.length}`);
  console.log(`🏆  LB Entries:     ${lbEntries.length}`);
  console.log("─".repeat(50));
  console.log("\n🔑  Admin login:");
  console.log("   Email:    alex@genzplug.com");
  console.log("   Password: Password123!");
  console.log("\n🔑  Creator login:");
  console.log("   Email:    zen@genzplug.com");
  console.log("   Password: Password123!\n");

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(err => {
  console.error("❌  Seed failed:", err);
  process.exit(1);
});
