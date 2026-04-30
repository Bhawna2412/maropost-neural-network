/**
 * Gemini API service — uses native node:https so no SDK install is needed.
 *
 * Environment variables consumed:
 *   GEMINI_API_KEY          — required; if absent all methods return graceful fallbacks
 *   GEMINI_MODEL            — generative model (default: gemini-1.5-flash)
 *   GEMINI_EMBEDDING_MODEL  — embedding model   (default: text-embedding-004)
 *   GEMINI_TEMPERATURE      — float 0–1         (default: 0.2)
 */

import { request as httpsRequest } from "node:https";

const GEMINI_API_KEY = process.env.GEMINI_API_KEY ?? "";
const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-1.5-flash";
const GEMINI_EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL ?? "text-embedding-004";
const GEMINI_TEMPERATURE = Number(process.env.GEMINI_TEMPERATURE ?? "0.2");

/** Expected dimensions for text-embedding-004 */
export const GEMINI_EMBEDDING_DIMENSIONS = 768;

// ---------------------------------------------------------------------------
// Low-level helpers
// ---------------------------------------------------------------------------

function httpsPost(url: string, body: unknown): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const payload = Buffer.from(JSON.stringify(body), "utf-8");
    const parsed = new URL(url);
    const options = {
      method: "POST",
      hostname: parsed.hostname,
      path: parsed.pathname + parsed.search,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": payload.length
      }
    };
    const req = httpsRequest(options, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf-8");
        try {
          const parsed = JSON.parse(raw) as unknown;
          if (res.statusCode && res.statusCode >= 400) {
            reject(new Error(`Gemini API error ${res.statusCode}: ${raw}`));
          } else {
            resolve(parsed);
          }
        } catch {
          reject(new Error(`Gemini non-JSON response: ${raw.slice(0, 200)}`));
        }
      });
    });
    req.on("error", reject);
    req.write(payload);
    req.end();
  });
}

/** Split an array into chunks of at most `size` items. */
function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Returns true when the service is usable (API key present).
 * Callers should check this and fall back to local embeddings when false.
 */
export const isGeminiAvailable = (): boolean => Boolean(GEMINI_API_KEY);

/**
 * Embed an array of texts using text-embedding-004.
 * Batches at 100 texts per request (Gemini limit).
 * Returns one 768-dim float array per input text.
 *
 * Throws on network / API errors — callers should catch and fall back.
 */
export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY not set — Gemini embeddings unavailable");
  }
  if (texts.length === 0) return [];

  const BATCH_SIZE = 100;
  const batches = chunkArray(texts, BATCH_SIZE);
  const results: number[][] = [];

  for (const batch of batches) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBEDDING_MODEL}:batchEmbedContents?key=${GEMINI_API_KEY}`;

    const body = {
      requests: batch.map((text) => ({
        model: `models/${GEMINI_EMBEDDING_MODEL}`,
        content: { parts: [{ text }] },
        taskType: "RETRIEVAL_DOCUMENT"
      }))
    };

    const response = await httpsPost(url, body) as {
      embeddings?: Array<{ values: number[] }>;
    };

    const embeddings = response.embeddings ?? [];
    for (const emb of embeddings) {
      results.push(emb.values);
    }
  }

  return results;
}

/**
 * Embed a single query string (uses RETRIEVAL_QUERY task type for better recall).
 */
export async function getQueryEmbedding(query: string): Promise<number[]> {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY not set");
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBEDDING_MODEL}:embedContent?key=${GEMINI_API_KEY}`;
  const body = {
    model: `models/${GEMINI_EMBEDDING_MODEL}`,
    content: { parts: [{ text: query }] },
    taskType: "RETRIEVAL_QUERY"
  };
  const response = await httpsPost(url, body) as {
    embedding?: { values: number[] };
  };
  const values = response.embedding?.values;
  if (!values || values.length !== GEMINI_EMBEDDING_DIMENSIONS) {
    throw new Error(`Unexpected embedding dimensions: got ${values?.length ?? 0}, expected ${GEMINI_EMBEDDING_DIMENSIONS}`);
  }
  return values;
}

/**
 * Synthesise an answer from retrieved context using gemini-1.5-flash.
 *
 * @param systemPrompt  — the full system instruction (includes role, product, uncertainty notes)
 * @param context       — retrieved chunk content, pre-formatted with [N] citation anchors
 * @returns synthesised answer string with inline [N] citations preserved
 *
 * Throws on error — callers should catch and fall back to the template answer.
 */
export async function generateAnswer(systemPrompt: string, context: string): Promise<string> {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY not set");
  }
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const fullPrompt = `${systemPrompt}\n\n---\nSOURCE CONTEXT:\n${context}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
    generationConfig: {
      temperature: GEMINI_TEMPERATURE,
      maxOutputTokens: 1024,
      candidateCount: 1
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_NONE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_NONE" }
    ]
  };

  const response = await httpsPost(url, body) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
      finishReason?: string;
    }>;
    error?: { message: string };
  };

  if (response.error) {
    throw new Error(`Gemini generateContent error: ${response.error.message}`);
  }

  const text = response.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned no text in generateContent response");
  }
  return text.trim();
}
