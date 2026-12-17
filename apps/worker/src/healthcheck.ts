import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Health check del contenedor del worker (`node dist/healthcheck.js`).
 *
 * Sale con código 0 si el latido es reciente y con 1 en caso contrario. No
 * arranca NestJS ni abre conexiones, para ser rápido y barato.
 */
const file = process.env['WORKER_HEARTBEAT_FILE'] ?? join(tmpdir(), 'dreamfive-worker.heartbeat');
const intervalMs = Number(process.env['WORKER_HEARTBEAT_INTERVAL_MS'] ?? 10_000);
const maxAgeMs = intervalMs * 3;

function parseHeartbeatTimestamp(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed) as {
      readonly timestamp?: unknown;
      readonly checks?: { readonly redis?: unknown; readonly database?: unknown };
    };
    if (parsed.checks?.redis !== 'ok' || parsed.checks.database !== 'ok') {
      return Number.NaN;
    }
    return typeof parsed.timestamp === 'number' ? parsed.timestamp : Number.NaN;
  }
  return Number(trimmed);
}

try {
  const raw = await readFile(file, 'utf8');
  const lastBeat = parseHeartbeatTimestamp(raw);
  process.exit(Number.isFinite(lastBeat) && Date.now() - lastBeat <= maxAgeMs ? 0 : 1);
} catch {
  process.exit(1);
}
