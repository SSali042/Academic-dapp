/**
 * server.js — AcademicDApp Express Backend
 *
 * Start:
 *   cd backend && node server.js
 *
 * Prerequisites:
 *   1. Copy .env.example → .env and fill values
 *   2. Start local Hardhat node: npx hardhat node
 *   3. Deploy contracts: npx hardhat ignition deploy ./ignition/modules/Deploy.ts --network localhost
 *   4. Paste contract addresses into .env
 */

import "dotenv/config";
import express from "express";
import cors from "cors";
import { router as announcementRouter } from "./routes/announcements.js";
import { documentRouter, chatRouter, ackRouter } from "./routes/other.js";

const app = express();
const PORT = process.env.PORT || 3001;

// ─────────────────────────────────────────────
//  Middleware
// ─────────────────────────────────────────────
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true }));

// ─────────────────────────────────────────────
//  Routes
// ─────────────────────────────────────────────
app.use("/api/announcement",  announcementRouter);
app.use("/api/announcements", announcementRouter);   // alias for GET list
app.use("/api/document",      documentRouter);
app.use("/api/documents",     documentRouter);
app.use("/api/chat",          chatRouter);
app.use("/api/acknowledge",   ackRouter);

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    contracts: {
      roleManager:       !!process.env.ROLE_MANAGER_ADDRESS,
      announcementLog:   !!process.env.ANNOUNCEMENT_LOG_ADDRESS,
      documentRegistry:  !!process.env.DOCUMENT_REGISTRY_ADDRESS,
      acknowledgmentLog: !!process.env.ACKNOWLEDGMENT_LOG_ADDRESS,
    },
    ai: !!process.env.ANTHROPIC_API_KEY,
  });
});

// ─────────────────────────────────────────────
//  Start
// ─────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════╗
║   AcademicDApp Backend — Port ${PORT}      ║
╠══════════════════════════════════════════╣
║  GET  /api/health                        ║
║  POST /api/announcement                  ║
║  GET  /api/announcements?group=MF1       ║
║  POST /api/document                      ║
║  POST /api/document/verify               ║
║  POST /api/chat                          ║
║  POST /api/acknowledge/:id               ║
╚══════════════════════════════════════════╝
  `);
});
