/**
 * BullMQ-backed ingestion queue.
 *
 * Design principles:
 * - The queue module owns Queue + Worker lifecycle only.
 * - ALL scraping logic stays in server.ts (passed in via `IngestionJobProcessor`).
 * - The worker updates ingestion_runs status via repository through the processor contract.
 * - REDIS_URL is required; when absent, `isQueueAvailable()` returns false and callers
 *   fall back to synchronous in-process execution.
 *
 * Job flow:
 *   HTTP route → createQueuedRun() → addIngestionJob() → returns 202
 *   BullMQ worker picks up job → processor() runs discovery + pipeline → done
 *
 * Status transitions (in ingestion_runs table):
 *   queued → processing → success | warning | failed
 */

import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface IngestionJobData {
  /** Single connector to discover and process */
  connectorId: string;
  /** The ingestion_runs.id row already created with status=queued */
  runId: string;
  /** Optional product scope passed from the request body */
  productIds?: string[];
}

/**
 * The processor function is provided by the caller (server.ts) so that all
 * scraping / repository logic stays co-located there.
 *
 * The processor is responsible for:
 *  - Calling repository.updateRunStatus(runId, "processing")
 *  - Running discovery + post-pipeline
 *  - Calling repository.updateRunStatus(runId, "success" | "warning" | "failed", ...)
 *
 * BullMQ will retry the job on unhandled exceptions (up to `attempts` configured below).
 */
export type IngestionJobProcessor = (data: IngestionJobData) => Promise<void>;

// ---------------------------------------------------------------------------
// Queue name constant — shared between producer and consumer
// ---------------------------------------------------------------------------

export const INGESTION_QUEUE_NAME = "ingestion-tasks";

// ---------------------------------------------------------------------------
// Redis connection
// ---------------------------------------------------------------------------

/** True when REDIS_URL is set. Routes use this to decide sync vs async. */
export const isQueueAvailable = (): boolean => Boolean(process.env.REDIS_URL);

/**
 * Create a fresh IORedis connection.
 * BullMQ requires `maxRetriesPerRequest: null` to disable the per-request
 * retry limit (BullMQ manages its own retry logic at the job level).
 */
function makeRedisConnection(): IORedis {
  const url = process.env.REDIS_URL ?? "redis://127.0.0.1:6379";
  return new IORedis(url, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: false
  });
}

// ---------------------------------------------------------------------------
// Queue (producer side)
// ---------------------------------------------------------------------------

let _queue: Queue<IngestionJobData> | null = null;

export function getIngestionQueue(): Queue<IngestionJobData> {
  if (!_queue) {
    _queue = new Queue<IngestionJobData>(INGESTION_QUEUE_NAME, {
      connection: makeRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: { count: 200 },
        removeOnFail: { count: 100 }
      }
    });
  }
  return _queue;
}

/**
 * Enqueue a single-connector ingestion job.
 * The run record (status=queued) must already exist before calling this.
 */
export async function addIngestionJob(
  connectorId: string,
  runId: string,
  productIds?: string[]
): Promise<void> {
  const data: IngestionJobData = { connectorId, runId, productIds };
  await getIngestionQueue().add("pipeline", data, {
    // Use runId as jobId so the DB record and queue job share the same identifier
    jobId: runId
  });
  console.log(`[queue] Enqueued ingestion job ${runId} for connector ${connectorId}`);
}

// ---------------------------------------------------------------------------
// Worker (consumer side)
// ---------------------------------------------------------------------------

let _worker: Worker<IngestionJobData> | null = null;

/**
 * Start the BullMQ worker in the same process as the HTTP server.
 * Call this once during server boot.
 *
 * @param processor — async function that runs discovery + pipeline for one connector.
 *                    Must not throw; exceptions are caught and counted as BullMQ job failures.
 */
export function startIngestionWorker(processor: IngestionJobProcessor): Worker<IngestionJobData> {
  if (_worker) return _worker;

  _worker = new Worker<IngestionJobData>(
    INGESTION_QUEUE_NAME,
    async (job) => {
      console.log(
        `[queue] Worker starting job ${job.id} — connector=${job.data.connectorId} run=${job.data.runId} attempt=${job.attemptsMade + 1}`
      );
      await processor(job.data);
    },
    {
      connection: makeRedisConnection(),
      concurrency: 2,
      // Lock duration 5 min — enough for even large Galaxy connectors
      lockDuration: 300_000
    }
  );

  _worker.on("completed", (job) => {
    console.log(`[queue] Job ${job.id} completed — connector=${job.data.connectorId}`);
  });

  _worker.on("failed", (job, err) => {
    console.error(
      `[queue] Job ${job?.id ?? "?"} failed — connector=${job?.data.connectorId ?? "?"}: ${err.message}`
    );
  });

  _worker.on("error", (err) => {
    console.error("[queue] Worker error:", err.message);
  });

  console.log(`[queue] Ingestion worker started (concurrency=2, queue=${INGESTION_QUEUE_NAME})`);
  return _worker;
}

/**
 * Gracefully shut down the worker and queue connections.
 * Call during process SIGTERM/SIGINT handling.
 */
export async function shutdownQueue(): Promise<void> {
  if (_worker) {
    await _worker.close();
    _worker = null;
  }
  if (_queue) {
    await _queue.close();
    _queue = null;
  }
}
