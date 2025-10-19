const express = require("express");
const router = express.Router();
const shortid = require("shortid");
const Url = require("../models/Url");

router.post("/shorten", async (req, res) => {
  try {
    const { longUrl, customAlias, expireInDays } = req.body;

    if (!longUrl) return res.status(400).json({ error: "longUrl is required" });

    // Check for existing URL
    let existing = await Url.findOne({ longUrl });
    if (existing && !customAlias) return res.json(existing);

    let shortUrl = customAlias || shortid.generate();

    // Ensure alias uniqueness
    if (customAlias) {
      const aliasExists = await Url.findOne({ shortUrl: customAlias });
      if (aliasExists)
        return res.status(400).json({ error: "Custom alias already exists" });
    }

    const expireAt = expireInDays
      ? new Date(Date.now() + expireInDays * 24 * 60 * 60 * 1000)
      : null;

    const newUrl = new Url({ longUrl, shortUrl, expireAt });
    await newUrl.save();

    res.status(201).json({
      longUrl,
      shortUrl: `${process.env.BASE_URL}/${shortUrl}`,
      expireAt,
      clicks: 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /:code - Redirect to original URL
router.get("/:code", async (req, res) => {
  try {
    const code = req.params.code;
    const url = await Url.findOne({ shortUrl: code });

    if (!url) return res.status(404).json({ error: "URL not found" });

    // Check for expiration
    if (url.expireAt && url.expireAt < new Date()) {
      await Url.deleteOne({ _id: url._id });
      return res.status(410).json({ error: "URL expired" });
    }

    // Increment click count
    url.clicks += 1;
    await url.save();

    return res.redirect(url.longUrl);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /analytics/:code - Fetch analytics for a short URL
router.get("/analytics/:code", async (req, res) => {
  try {
    const url = await Url.findOne({ shortUrl: req.params.code });
    if (!url) return res.status(404).json({ error: "URL not found" });
    res.json({
      longUrl: url.longUrl,
      shortUrl: `${process.env.BASE_URL}/${url.shortUrl}`,
      clicks: url.clicks,
      createdAt: url.createdAt,
      expireAt: url.expireAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
