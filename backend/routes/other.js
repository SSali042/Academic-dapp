/**
 * routes/documents.js  — document upload + verification
 * routes/chat.js       — RAG chat endpoint
 * routes/acks.js       — acknowledgment endpoints
 *
 * All combined in this file for brevity; split into separate files if desired.
 */

import { Router } from "express";
import multer from "multer";
import { createHash } from "crypto";
import {
  registerDocument,
  verifyDocumentHash,
  sha256File,
  getAcknowledgers,
  getAcknowledgmentCount,
  acknowledgeOnChain,
  getStudentGroup,
} from "../services/blockchain.service.js";
import { indexDocument, chat, getStoreStats } from "../services/rag.service.js";

// ─────────────────────────────────────────────
//  Documents
// ─────────────────────────────────────────────

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });
const documentsCache = [];

export const documentRouter = Router();

// POST /api/document — upload + register on-chain
documentRouter.post("/", upload.single("file"), async (req, res) => {
  try {
    const { targetGroup } = req.body;
    const file = req.file;

    if (!file) return res.status(400).json({ error: "No file uploaded" });
    if (!targetGroup) return res.status(400).json({ error: "targetGroup required" });

    const { txHash, fileHash, blockNumber } = await registerDocument({
      fileBuffer: file.buffer,
      fileName: file.originalname,
      targetGroup,
    });

    // Index text content in RAG (if text/plain or small pdf we extract text)
    let textContent = "";
    if (file.mimetype === "text/plain") {
      textContent = file.buffer.toString("utf-8");
    } else {
      textContent = `Document: ${file.originalname} (${file.mimetype}) — contenu binaire enregistré sur la blockchain`;
    }

    await indexDocument({
      id: `doc-${fileHash.slice(0, 10)}`,
      content: textContent,
      targetGroup,
      type: "document",
      metadata: { fileName: file.originalname, fileHash, txHash },
    });

    documentsCache.push({
      fileHash,
      fileName: file.originalname,
      targetGroup,
      txHash,
      blockNumber,
      timestamp: Math.floor(Date.now() / 1000),
    });

    res.json({ success: true, fileHash, txHash, blockNumber, fileName: file.originalname });
  } catch (err) {
    console.error("[POST /api/document]", err);
    res.status(500).json({ error: err.message });
  }
});

// POST /api/document/verify — drag & drop verification
documentRouter.post("/verify", upload.single("file"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file uploaded" });

    const fileHash = sha256File(file.buffer);
    const { isValid, id } = await verifyDocumentHash(fileHash);

    res.json({ isValid, fileHash, documentId: id, fileName: file.originalname });
  } catch (err) {
    console.error("[POST /api/document/verify]", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/documents
documentRouter.get("/", (req, res) => {
  const { group } = req.query;
  const filtered = group
    ? documentsCache.filter((d) => d.targetGroup === "ALL" || d.targetGroup === group)
    : documentsCache;
  res.json({ documents: filtered });
});

// ─────────────────────────────────────────────
//  Chat (RAG)
// ─────────────────────────────────────────────

export const chatRouter = Router();

// POST /api/chat
chatRouter.post("/", async (req, res) => {
  try {
    const { question, walletAddress, group } = req.body;

    if (!question) return res.status(400).json({ error: "question required" });

    // Resolve student group from RoleManager if not provided
    let studentGroup = group;
    if (!studentGroup && walletAddress && process.env.ROLE_MANAGER_ADDRESS) {
      studentGroup = await getStudentGroup(walletAddress);
    }
    studentGroup = studentGroup || "ALL";

    const { answer, sources } = await chat(question, studentGroup, walletAddress || "anonymous");

    res.json({ answer, sources, studentGroup });
  } catch (err) {
    console.error("[POST /api/chat]", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/chat/stats (admin debug)
chatRouter.get("/stats", (req, res) => {
  res.json(getStoreStats());
});

// ─────────────────────────────────────────────
//  Acknowledgments
// ─────────────────────────────────────────────

export const ackRouter = Router();

// POST /api/acknowledge/:id  — sign on-chain (student provides their private key in prod
//   this would be done client-side via MetaMask; here we accept a signed payload)
ackRouter.post("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { studentPrivateKey } = req.body;

    if (!studentPrivateKey) {
      return res.status(400).json({ error: "studentPrivateKey required (in production, use MetaMask client-side)" });
    }

    const { txHash, blockNumber } = await acknowledgeOnChain(id, studentPrivateKey);
    res.json({ success: true, txHash, blockNumber, announcementId: id });
  } catch (err) {
    console.error("[POST /api/acknowledge]", err);
    res.status(500).json({ error: err.message });
  }
});

// GET /api/acknowledge/:id/count
ackRouter.get("/:id/count", async (req, res) => {
  try {
    const count = await getAcknowledgmentCount(req.params.id);
    res.json({ announcementId: req.params.id, count: count.toString() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/acknowledge/:id/list
ackRouter.get("/:id/list", async (req, res) => {
  try {
    const list = await getAcknowledgers(req.params.id);
    res.json({ announcementId: req.params.id, acknowledgers: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
