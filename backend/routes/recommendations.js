/**
 * GenZPlug — AI Recommendation Engine
 *
 * Hybrid recommendation combining:
 *   1. Collaborative filtering  (users with similar taste)
 *   2. Content-based filtering  (post tag/topic similarity)
 *   3. Engagement-decay scoring (Wilson score + time decay)
 *   4. Social graph boost       (posts from followed users' likes)
 *   5. Diversity injection      (avoids echo chambers)
 *
 * GET /api/recommendations/feed     - personalised post feed
 * GET /api/recommendations/users    - "People you may know"
 * GET /api/recommendations/servers  - "Servers for you"
 * GET /api/recommendations/creators - "Creators to follow"
 */

const router   = require("express").Router();
const mongoose = require("mongoose");
const { Post } = require("../models/Post");
const { Server } = require("../models/Server");
const User   = require("../models/User");
const { LeaderboardEntry } = require("../models/Notification");

// ─── Wilson score lower bound (for ranking with confidence) ───────────────────
function wilsonScore(ups, total, z = 1.96) {
  if (total === 0) return 0;
  const p    = ups / total;
  const denom = 1 + (z * z) / total;
  const centre = p + (z * z) / (2 * total);
  const interval = z * Math.sqrt((p * (1 - p) + (z * z) / (4 * total)) / total);
  return (centre - interval) / denom;
}

// ─── Time decay factor ────────────────────────────────────────────────────────
function timeDecay(createdAt, halfLifeHours = 12) {
  const ageHours = (Date.now() - new Date(createdAt).getTime()) / 3_600_000;
  return Math.pow(0.5, ageHours / halfLifeHours);
}

// ─── Tag similarity (Jaccard) ─────────────────────────────────────────────────
function jaccardSim(setA, setB) {
  const a = new Set(setA);
  const b = new Set(setB);
  const intersection = [...a].filter(x => b.has(x)).length;
  const union        = new Set([...a, ...b]).size;
  return union === 0 ? 0 : intersection / union;
}

// ─── Score a single post for a user ──────────────────────────────────────────
function scorePost(post, userProfile) {
  const { followingSet, likedTagFreq, savedTagFreq } = userProfile;

  const isFollowed    = followingSet.has(post.author?.toString());
  const engagementRaw = post.likes.length + post.commentCount * 2 + post.shares * 1.5 + post.views * 0.05;
  const wilson        = wilsonScore(post.likes.length, Math.max(post.views, 1));
  const decay         = timeDecay(post.createdAt);

  // Tag affinity — how much does this post align with user's interest profile?
  const allUserTags   = { ...likedTagFreq, ...savedTagFreq };
  const userTagSet    = Object.keys(allUserTags);
  const tagAffinity   = jaccardSim(userTagSet, post.tags || []);

  // Weighted affinity (liked tags weight more than saved)
  const weightedTagScore = (post.tags || []).reduce((acc, tag) => {
    const likeWeight = (likedTagFreq[tag] || 0) * 1.5;
    const saveWeight = (savedTagFreq[tag] || 0) * 1.0;
    return acc + likeWeight + saveWeight;
  }, 0);

  // Final score
  const score =
    wilson             * 40   +   // Quality signal
    decay              * 20   +   // Freshness
    tagAffinity        * 15   +   // Content relevance
    weightedTagScore   * 10   +   // Personal interest
    (isFollowed ? 1 : 0) * 15;   // Social boost

  return score;
}

// ─── Build user interest profile ─────────────────────────────────────────────
async function buildUserProfile(userId) {
  const user = await User.findById(userId)
    .select("following likedPosts savedPosts blockedUsers")
    .lean();

  // Frequency maps of tags from liked/saved posts
  const [likedPosts, savedPosts] = await Promise.all([
    Post.find({ likes: userId, createdAt: { $gte: new Date(Date.now() - 30 * 86400000) } })
      .select("tags author").lean(),
    Post.find({ saves: userId }).select("tags author").lean(),
  ]);

  const tagFreq = (posts) => posts.reduce((acc, p) => {
    (p.tags || []).forEach(t => { acc[t] = (acc[t] || 0) + 1; });
    return acc;
  }, {});

  return {
    followingSet:  new Set((user?.following || []).map(id => id.toString())),
    blockedSet:    new Set((user?.blockedUsers || []).map(id => id.toString())),
    likedTagFreq:  tagFreq(likedPosts),
    savedTagFreq:  tagFreq(savedPosts),
    likedAuthorIds:new Set(likedPosts.map(p => p.author?.toString())),
  };
}

// ─── GET /feed ────────────────────────────────────────────────────────────────
router.get("/feed", async (req, res, next) => {
  try {
    const { page = 1, limit = 20, forceRefresh } = req.query;
    const userId = req.user._id;

    const userProfile = await buildUserProfile(userId);
    const { followingSet, blockedSet } = userProfile;

    // Candidate pool: 5× the requested limit for scoring + ranking
    const candidateLimit = +limit * 5;
    const since          = new Date(Date.now() - 72 * 3600_000); // 72h window

    // Fetch candidates (split: following + discovery)
    const [followingPosts, discoveryPosts] = await Promise.all([
      Post.find({
        author:     { $in: [...followingSet], $nin: [...blockedSet, userId] },
        visibility: { $in: ["public","followers"] },
        isHidden:   false,
        createdAt:  { $gte: since },
      })
        .sort({ createdAt: -1 })
        .limit(Math.ceil(candidateLimit * 0.5))
        .populate("author", "displayName username avatar isVerified level badges")
        .lean(),

      Post.find({
        author:     { $nin: [...blockedSet, userId, ...followingSet] },
        visibility: "public",
        isHidden:   false,
        createdAt:  { $gte: since },
        score:      { $gte: 0.5 },
      })
        .sort({ score: -1 })
        .limit(Math.ceil(candidateLimit * 0.5))
        .populate("author", "displayName username avatar isVerified level badges")
        .lean(),
    ]);

    // Score & rank all candidates
    const all = [...followingPosts, ...discoveryPosts];
    const scored = all.map(post => ({
      ...post,
      _recScore: scorePost(post, userProfile),
      isLiked:   (post.likes || []).some(id => id.toString() === userId.toString()),
      isSaved:   (post.saves || []).some(id => id.toString() === userId.toString()),
    }));

    // Sort by rec score descending
    scored.sort((a, b) => b._recScore - a._recScore);

    // Diversity: don't show more than 2 posts from the same author in top 20
    const diverse = [];
    const authorCount: Record<string, number> = {};
    for (const post of scored) {
      const aid = post.author?._id?.toString() || post.author?.toString();
      authorCount[aid] = (authorCount[aid] || 0) + 1;
      if (authorCount[aid] <= 2) diverse.push(post);
      if (diverse.length >= +limit * 3) break;
    }

    // Paginate
    const start    = (+page - 1) * +limit;
    const paginated = diverse.slice(start, start + +limit);

    // Inject 1 sponsored/trending post per 10 posts (diversity injection)
    const hasSponsored = paginated.some(p => p.isSponsored);
    if (!hasSponsored && +page === 1) {
      const trending = await Post.findOne({ isSponsored: true, isHidden: false })
        .sort({ createdAt: -1 })
        .populate("author", "displayName username avatar isVerified")
        .lean();
      if (trending) paginated.splice(3, 0, { ...trending, _recScore: 999, isLiked: false, isSaved: false });
    }

    res.json({
      success:     true,
      posts:       paginated.slice(0, +limit),
      page:        +page,
      hasMore:     diverse.length > start + +limit,
      algorithm:   "hybrid-v2",
    });
  } catch (err) { next(err); }
});

// ─── GET /users — "People You May Know" ──────────────────────────────────────
router.get("/users", async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    const userId = req.user._id.toString();
    const user   = await User.findById(userId).select("following blockedUsers").lean();
    const excluded = new Set([
      userId,
      ...(user?.following || []).map(id => id.toString()),
      ...(user?.blockedUsers || []).map(id => id.toString()),
    ]);

    // Approach: friends-of-friends (2nd degree connections)
    const fofAgg = await User.aggregate([
      { $match: { _id: { $in: user?.following || [] } } },
      { $project: { following: 1 } },
      { $unwind: "$following" },
      { $match: { "following": { $nin: [...excluded].map(id => new mongoose.Types.ObjectId(id)) } } },
      { $group: { _id: "$following", mutualCount: { $sum: 1 } } },
      { $sort:  { mutualCount: -1 } },
      { $limit: +limit * 3 },
      { $lookup: {
          from:         "users",
          localField:   "_id",
          foreignField: "_id",
          as:           "userDoc",
          pipeline:     [{ $project: { displayName:1, username:1, avatar:1, isVerified:1, level:1, badges:1, followers:1, bio:1 } }],
      }},
      { $unwind: "$userDoc" },
      { $addFields: { followerCount: { $size: { $ifNull: ["$userDoc.followers", []] } } } },
      { $sort: { mutualCount: -1, followerCount: -1 } },
      { $limit: +limit },
    ]);

    // If not enough fof, fill with popular accounts
    if (fofAgg.length < +limit) {
      const popular = await User.find({
        _id:      { $nin: [...excluded] },
        isBanned: false,
      })
        .sort({ "followers.length": -1 })
        .limit(+limit - fofAgg.length)
        .select("displayName username avatar isVerified level badges bio followers");

      fofAgg.push(...popular.map(u => ({ userDoc: u, mutualCount: 0 })));
    }

    res.json({ success: true, users: fofAgg.map(r => ({ ...r.userDoc, mutualConnections: r.mutualCount })) });
  } catch (err) { next(err); }
});

// ─── GET /servers — "Servers For You" ────────────────────────────────────────
router.get("/servers", async (req, res, next) => {
  try {
    const { limit = 8 } = req.query;
    const userId = req.user._id;

    // Joined server IDs to exclude
    const joinedIds = (await Server.find({ "members.user": userId }, "_id").lean()).map(s => s._id);

    // Build tag affinity from user's posts
    const myPosts  = await Post.find({ author: userId }).select("tags").lean();
    const topTags  = Object.entries(
      myPosts.flatMap(p => p.tags || []).reduce((acc, t) => ({ ...acc, [t]: (acc[t] || 0) + 1 }), {} as Record<string, number>)
    ).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t);

    // Find servers with matching category/tags, high member count
    const servers = await Server.find({
      _id:      { $nin: joinedIds },
      isPublic: true,
      $or: [
        { tags:     { $in: topTags } },
        { score:    { $gte: 5 } },
      ],
    })
      .sort({ score: -1, memberCount: -1 })
      .limit(+limit)
      .select("-members -bannedWords")
      .populate("owner", "displayName avatar isVerified");

    res.json({ success: true, servers });
  } catch (err) { next(err); }
});

// ─── GET /creators — "Creators to Follow" ────────────────────────────────────
router.get("/creators", async (req, res, next) => {
  try {
    const { limit = 10 } = req.query;
    const userId = req.user._id.toString();
    const user   = await User.findById(userId).select("following").lean();
    const alreadyFollowing = new Set((user?.following || []).map(id => id.toString()));

    const creators = await User.find({
      _id:       { $ne: userId, $nin: [...alreadyFollowing] },
      isCreator: true,
      isBanned:  false,
      "stats.totalViews": { $gte: 1000 },
    })
      .sort({ "followers.length": -1, "stats.totalEarnings": -1 })
      .limit(+limit)
      .select("displayName username avatar bio isVerified level badges followers stats");

    res.json({ success: true, creators });
  } catch (err) { next(err); }
});

// ─── GET /trending-tags — AI-powered trending topics ─────────────────────────
router.get("/trending-tags", async (req, res, next) => {
  try {
    const { hours = 6, limit = 15 } = req.query;
    const since = new Date(Date.now() - +hours * 3600_000);

    // Weighted by engagement: each like=1, comment=2, share=3
    const agg = await Post.aggregate([
      { $match: { createdAt: { $gte: since }, isHidden: false, visibility: "public" } },
      { $project: {
          tags: 1,
          weight: { $add: [
            { $size: "$likes" },
            { $multiply: ["$commentCount", 2] },
            { $multiply: ["$shares", 3] },
          ]},
      }},
      { $unwind: "$tags" },
      { $group: { _id: "$tags", score: { $sum: "$weight" }, postCount: { $sum: 1 } } },
      { $sort: { score: -1 } },
      { $limit: +limit },
    ]);

    res.json({ success: true, tags: agg.map(t => ({ tag: t._id, score: t.score, postCount: t.postCount })), since });
  } catch (err) { next(err); }
});

module.exports = router;
