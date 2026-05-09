/**
 * blockchain.service.js
 * Wraps all interactions with the four smart contracts using viem.
 * Uses a dedicated wallet client for write operations and a public client for reads.
 */

import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  toHex,
  parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { hardhat } from "viem/chains";
import { createHash } from "crypto";

// ─────────────────────────────────────────────
//  ABIs (minimal — only used functions)
// ─────────────────────────────────────────────

const ANNOUNCEMENT_ABI = parseAbi([
  "function publish(bytes32 contentHash, string category, string targetGroup, string title) returns (uint256)",
  "function verify(uint256 id, bytes32 contentHash) view returns (bool)",
  "function getAnnouncement(uint256 id) view returns (tuple(uint256 id, bytes32 contentHash, string category, string targetGroup, string title, uint256 timestamp, address publisher, bool exists))",
  "function totalAnnouncements() view returns (uint256)",
  "event AnnouncementPublished(uint256 indexed id, bytes32 indexed contentHash, string indexed category, string targetGroup, address publisher, uint256 timestamp)",
]);

const DOCUMENT_ABI = parseAbi([
  "function register(bytes32 fileHash, string fileName, string targetGroup) returns (uint256)",
  "function verifyDocument(bytes32 fileHash) view returns (bool, uint256)",
  "function getDocument(uint256 id) view returns (tuple(uint256 id, bytes32 fileHash, string fileName, string targetGroup, uint256 timestamp, address registrar, bool exists))",
  "function totalDocuments() view returns (uint256)",
]);

const ACKNOWLEDGMENT_ABI = parseAbi([
  "function acknowledge(uint256 announcementId)",
  "function hasAcknowledged(uint256 announcementId, address student) view returns (bool)",
  "function getAcknowledgers(uint256 announcementId) view returns (address[])",
  "function getAcknowledgmentCount(uint256 announcementId) view returns (uint256)",
  "function getAcknowledgmentTime(uint256 announcementId, address student) view returns (uint256)",
  "event Acknowledged(uint256 indexed announcementId, address indexed student, uint256 timestamp)",
]);

const ROLE_ABI = parseAbi([
  "function getGroup(address account) view returns (string)",
  "function isProfessor(address account) view returns (bool)",
  "function isStudent(address account) view returns (bool)",
  "function isAdmin(address account) view returns (bool)",
]);

// ─────────────────────────────────────────────
//  Client setup
// ─────────────────────────────────────────────

function createClients(privateKey) {
  const account = privateKeyToAccount(privateKey);
  const chain = hardhat;
  const transport = http(process.env.RPC_URL || "http://127.0.0.1:8545");

  const publicClient = createPublicClient({ chain, transport });
  const walletClient = createWalletClient({ chain, transport, account });

  return { publicClient, walletClient, account };
}

// ─────────────────────────────────────────────
//  Hash utilities
// ─────────────────────────────────────────────

export function hashContent(text) {
  return keccak256(toHex(text));
}

export function sha256File(buffer) {
  const hash = createHash("sha256").update(buffer).digest("hex");
  return `0x${hash}`;
}

// ─────────────────────────────────────────────
//  AnnouncementLog operations
// ─────────────────────────────────────────────

export async function publishAnnouncement({ content, category, targetGroup, title }) {
  const { publicClient, walletClient, account } = createClients(
    process.env.PROFESSOR_PRIVATE_KEY
  );
  const address = process.env.ANNOUNCEMENT_LOG_ADDRESS;
  const contentHash = hashContent(content);

  const txHash = await walletClient.writeContract({
    address,
    abi: ANNOUNCEMENT_ABI,
    functionName: "publish",
    args: [contentHash, category, targetGroup, title],
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

  // Extract the announcement id from the AnnouncementPublished event
  const logs = await publicClient.getLogs({
    address,
    abi: ANNOUNCEMENT_ABI,
    eventName: "AnnouncementPublished",
    fromBlock: receipt.blockNumber,
    toBlock: receipt.blockNumber,
  });

  const id = logs[0]?.args?.id ?? 0n;

  return { txHash, contentHash, id: id.toString(), blockNumber: receipt.blockNumber.toString() };
}

export async function verifyAnnouncement(id, content) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  const address = process.env.ANNOUNCEMENT_LOG_ADDRESS;
  const contentHash = hashContent(content);

  const isValid = await publicClient.readContract({
    address,
    abi: ANNOUNCEMENT_ABI,
    functionName: "verify",
    args: [BigInt(id), contentHash],
  });

  return { isValid, contentHash };
}

export async function getAnnouncement(id) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  const ann = await publicClient.readContract({
    address: process.env.ANNOUNCEMENT_LOG_ADDRESS,
    abi: ANNOUNCEMENT_ABI,
    functionName: "getAnnouncement",
    args: [BigInt(id)],
  });
  return ann;
}

export async function getTotalAnnouncements() {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  return publicClient.readContract({
    address: process.env.ANNOUNCEMENT_LOG_ADDRESS,
    abi: ANNOUNCEMENT_ABI,
    functionName: "totalAnnouncements",
  });
}

// ─────────────────────────────────────────────
//  DocumentRegistry operations
// ─────────────────────────────────────────────

export async function registerDocument({ fileBuffer, fileName, targetGroup }) {
  const { publicClient, walletClient } = createClients(
    process.env.PROFESSOR_PRIVATE_KEY
  );
  const address = process.env.DOCUMENT_REGISTRY_ADDRESS;
  const fileHash = sha256File(fileBuffer);

  const txHash = await walletClient.writeContract({
    address,
    abi: DOCUMENT_ABI,
    functionName: "register",
    args: [fileHash, fileName, targetGroup],
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });

  return { txHash, fileHash, blockNumber: receipt.blockNumber.toString() };
}

export async function verifyDocumentHash(fileHash) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  const [isValid, id] = await publicClient.readContract({
    address: process.env.DOCUMENT_REGISTRY_ADDRESS,
    abi: DOCUMENT_ABI,
    functionName: "verifyDocument",
    args: [fileHash],
  });
  return { isValid, id: id.toString() };
}

// ─────────────────────────────────────────────
//  AcknowledgmentLog operations
// ─────────────────────────────────────────────

export async function acknowledgeOnChain(announcementId, studentPrivateKey) {
  const { publicClient, walletClient } = createClients(studentPrivateKey);
  const address = process.env.ACKNOWLEDGMENT_LOG_ADDRESS;

  const txHash = await walletClient.writeContract({
    address,
    abi: ACKNOWLEDGMENT_ABI,
    functionName: "acknowledge",
    args: [BigInt(announcementId)],
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
  return { txHash, blockNumber: receipt.blockNumber.toString() };
}

export async function getAcknowledgers(announcementId) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  return publicClient.readContract({
    address: process.env.ACKNOWLEDGMENT_LOG_ADDRESS,
    abi: ACKNOWLEDGMENT_ABI,
    functionName: "getAcknowledgers",
    args: [BigInt(announcementId)],
  });
}

export async function getAcknowledgmentCount(announcementId) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  return publicClient.readContract({
    address: process.env.ACKNOWLEDGMENT_LOG_ADDRESS,
    abi: ACKNOWLEDGMENT_ABI,
    functionName: "getAcknowledgmentCount",
    args: [BigInt(announcementId)],
  });
}

// ─────────────────────────────────────────────
//  RoleManager operations
// ─────────────────────────────────────────────

export async function getStudentGroup(walletAddress) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  return publicClient.readContract({
    address: process.env.ROLE_MANAGER_ADDRESS,
    abi: ROLE_ABI,
    functionName: "getGroup",
    args: [walletAddress],
  });
}

export async function checkRole(walletAddress) {
  const { publicClient } = createClients(process.env.ADMIN_PRIVATE_KEY);
  const [isAdmin, isProfessor, isStudent] = await Promise.all([
    publicClient.readContract({ address: process.env.ROLE_MANAGER_ADDRESS, abi: ROLE_ABI, functionName: "isAdmin", args: [walletAddress] }),
    publicClient.readContract({ address: process.env.ROLE_MANAGER_ADDRESS, abi: ROLE_ABI, functionName: "isProfessor", args: [walletAddress] }),
    publicClient.readContract({ address: process.env.ROLE_MANAGER_ADDRESS, abi: ROLE_ABI, functionName: "isStudent", args: [walletAddress] }),
  ]);
  return { isAdmin, isProfessor, isStudent };
}
