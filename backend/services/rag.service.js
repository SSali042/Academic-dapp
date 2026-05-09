/**
 * rag.service.js
 * Retrieval-Augmented Generation (RAG) pipeline.
 *
 * Pipeline:
 *  1. INDEX  — Announcement/document text is chunked and stored with an
 *              embedding (cosine-similarity search via dot product on float32 arrays).
 *  2. QUERY  — Student question is embedded, K-nearest chunks are retrieved.
 *  3. GENERATE — Context + question are sent to the Claude API. Response is
 *                filtered by student group (permission-aware).
 *
 * Embedding model: text-embedding-3-small via OpenAI-compatible endpoint,
 * or a local lightweight model. Falls back to TF-IDF bag-of-words if no key.
 *
 * LLM: Claude claude-sonnet-4-20250514 via Anthropic Messages API.
 */

import { hashContent } from "./blockchain.service.js";

// ─────────────────────────────────────────────
//  In-memory vector store
// ─────────────────────────────────────────────

const vectorStore = [];

/**
 * Chunk text into overlapping segments of ~400 chars.
 */
function chunkText(text, chunkSize = 400, overlap = 80) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    chunks.push(text.slice(start, start + chunkSize));
    start += chunkSize - overlap;
  }
  return chunks;
}

/**
 * Simple TF-IDF embedding (fallback, no API key required).
 * Returns a fixed-length float32 array via term frequency over a shared vocabulary.
 */
const vocabulary = new Map();
let vocabSize = 0;

function tokenize(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u00C0-\u024F ]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function buildEmbedding(text) {
  const tokens = tokenize(text);
  const freq = new Map();
  for (const t of tokens) {
    if (!vocabulary.has(t)) {
      vocabulary.set(t, vocabSize++);
    }
    freq.set(t, (freq.get(t) || 0) + 1);
  }

  const vec = new Float32Array(Math.max(vocabSize, 512));
  for (const [term, count] of freq) {
    const idx = vocabulary.get(term);
    if (idx !== undefined) vec[idx] = count / tokens.length;
  }

  // L2-normalise
  let norm = 0;
  for (const v of vec) norm += v * v;
  norm = Math.sqrt(norm) || 1;
  return vec.map((v) => v / norm);
}

async function getEmbedding(text) {
  // If Anthropic API key exists, we could call an embedding endpoint.
  // For this project we use the TF-IDF fallback — zero external dependencies.
  return buildEmbedding(text);
}

function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot; // vectors are already L2-normalised
}

// ─────────────────────────────────────────────
//  Public API
// ─────────────────────────────────────────────

/**
 * Index a new document (announcement or uploaded file) into the vector store.
 * @param {Object} doc
 * @param {string} doc.id           Unique identifier (announcement id or doc id)
 * @param {string} doc.content      Full text content
 * @param {string} doc.targetGroup  "ALL" or group code
 * @param {string} doc.type         "announcement" | "document"
 * @param {Object} doc.metadata     Extra metadata (title, category, timestamp, …)
 */
export async function indexDocument(doc) {
  const chunks = chunkText(doc.content);
  for (const chunk of chunks) {
    const embedding = await getEmbedding(chunk);
    vectorStore.push({
      id: doc.id,
      chunk,
      embedding,
      targetGroup: doc.targetGroup,
      type: doc.type,
      metadata: doc.metadata,
    });
  }
  console.log(
    `[RAG] Indexed ${chunks.length} chunk(s) for ${doc.type} #${doc.id}`
  );
}

/**
 * Retrieve the K most relevant chunks for a query, filtered by student group.
 */
export async function retrieve(query, studentGroup, k = 5) {
  const queryEmbedding = await getEmbedding(query);

  const scored = vectorStore
    .filter(
      (entry) =>
        entry.targetGroup === "ALL" || entry.targetGroup === studentGroup
    )
    .map((entry) => ({
      ...entry,
      score: cosineSimilarity(queryEmbedding, entry.embedding),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, k);

  return scored;
}

/**
 * Generate a RAG response using Claude.
 * @param {string} question       Student's question
 * @param {string} studentGroup   Student's group (from RoleManager)
 * @param {string} walletAddress  Student's wallet address
 */
export async function chat(question, studentGroup, walletAddress) {
  // 1. Retrieve relevant context
  const chunks = await retrieve(question, studentGroup);

  if (chunks.length === 0) {
    return {
      answer:
        "Je n'ai trouvé aucune information pertinente dans les annonces et documents disponibles pour votre groupe.",
      sources: [],
    };
  }

  const context = chunks
    .map(
      (c, i) =>
        `[Source ${i + 1} — ${c.type} #${c.id} — groupe: ${c.targetGroup}]\n${c.chunk}`
    )
    .join("\n\n---\n\n");

  // 2. Build system prompt (permission-aware)
  const systemPrompt = `Tu es l'assistant académique intelligent d'un cours universitaire.
Tu réponds UNIQUEMENT à partir du contexte fourni ci-dessous (annonces et documents du cours).
Tu ne dois JAMAIS inventer d'informations non présentes dans le contexte.

Identité de l'étudiant:
- Adresse wallet: ${walletAddress}
- Groupe: ${studentGroup || "non assigné"}

RÈGLES IMPORTANTES:
- Réponds en français, de manière concise et précise.
- Si une information n'est pas dans le contexte, dis que tu n'as pas cette information.
- Ne divulgue jamais d'informations destinées à un autre groupe.
- Tu peux citer le numéro d'annonce (#id) pour que l'étudiant puisse la consulter.

CONTEXTE (annonces et documents de ton groupe):
${context}`;

  // 3. Call Claude API
  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: systemPrompt,
      messages: [{ role: "user", content: question }],
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Claude API error: ${err}`);
  }

  const data = await response.json();
  const answer = data.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");

  return {
    answer,
    sources: chunks.map((c) => ({
      id: c.id,
      type: c.type,
      targetGroup: c.targetGroup,
      metadata: c.metadata,
    })),
  };
}

/**
 * Return current store stats (for admin/debug).
 */
export function getStoreStats() {
  return {
    totalChunks: vectorStore.length,
    vocabSize,
  };
}
