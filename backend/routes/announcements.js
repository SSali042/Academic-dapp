/**
 * routes/announcements.js
 * POST /api/announcement   — publish (professor)
 * GET  /api/announcements  — list all (filtered by group)
 * GET  /api/verify/:id     — verify integrity on-chain
 */

import { Router } from "express";
import {
  publishAnnouncement,
  verifyAnnouncement,
  getAnnouncement,
  getTotalAnnouncements,
} from "../services/blockchain.service.js";
import { indexDocument } from "../services/rag.service.js";

const router = Router();

// In-memory store mirroring on-chain data (for list endpoint without on-chain loop)
const announcementsCache = [];

// POST /api/announcement
router.post("/", async (req, res) => {
  try {
    const { content, category, targetGroup, title, walletAddress } = req.body;

    if (!content || !category || !targetGroup || !title) {
      return res.status(400).json({ error: "Missing required fields: content, category, targetGroup, title" });
    }

    // 1. Publish on-chain
    const { txHash, contentHash, id, blockNumber } = await publishAnnouncement({
      content,
      category,
      targetGroup,
      title,
    });

    // 2. Index in RAG vector store
    const metadata = { title, category, targetGroup, timestamp: Date.now() };
    await indexDocument({
      id,
      content: `[${category.toUpperCase()}] ${title}\n${content}`,
      targetGroup,
      type: "announcement",
      metadata,
    });

    // 3. Cache for list endpoint
    announcementsCache.push({
      id,
      title,
      category,
      targetGroup,
      content,
      contentHash,
      txHash,
      blockNumber,
      timestamp: Math.floor(Date.now() / 1000),
      publisher: walletAddress,
    });

    res.json({ success: true, id, txHash, contentHash, blockNumber });
  } catch (err) {
    console.error("[POST /api/announcement]", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/announcements?group=MF1
router.get("/", (req, res) => {
  const { group } = req.query;
  const filtered = group
    ? announcementsCache.filter(
        (a) => a.targetGroup === "ALL" || a.targetGroup === group
      )
    : announcementsCache;

  res.json({ announcements: filtered });
});

// GET /api/verify/:id?content=...
router.get("/verify/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.query;

    if (!content) {
      return res.status(400).json({ error: "Query param ?content= required" });
    }

    const { isValid, contentHash } = await verifyAnnouncement(id, content);
    res.json({ isValid, contentHash, id });
  } catch (err) {
    console.error("[GET /api/verify]", err);
    res.status(500).json({ error: err.message });
  }
});

export { router, announcementsCache };
