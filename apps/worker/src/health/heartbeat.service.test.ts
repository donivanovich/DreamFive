import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseWorkerEnv } from '../config/env.schema.js';
import type { WorkerPrismaService } from '../database/worker-prisma.service.js';
import { HeartbeatService } from './heartbeat.service.js';

describe('HeartbeatService', () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) {
        await rm(dir, { recursive: true, force: true });
      }
    }
  });

  async function createHarness(options: {
    readonly redisShouldFail?: boolean;
    readonly dbShouldFail?: boolean;
  }) {
    const dir = await mkdtemp(join(tmpdir(), 'dreamfive-hb-'));
    tempDirs.push(dir);
    const heartbeatFile = join(dir, 'worker.heartbeat');

    const env = parseWorkerEnv({
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
      REDIS_HOST: 'localhost',
      WORKER_HEARTBEAT_FILE: heartbeatFile,
      WORKER_HEARTBEAT_INTERVAL_MS: '5000',
    });

    const prisma = {
      ping: options.dbShouldFail
        ? vi.fn().mockRejectedValue(new Error('DB down'))
        : vi.fn().mockResolvedValue(undefined),
    } as unknown as WorkerPrismaService;

    const service = new HeartbeatService(env, prisma);
    const fakeRedis = {
      status: 'ready',
      connect: vi.fn().mockResolvedValue(undefined),
      ping: options.redisShouldFail
        ? vi.fn().mockRejectedValue(new Error('Redis down'))
        : vi.fn().mockResolvedValue('PONG'),
      quit: vi.fn().mockResolvedValue('OK'),
    };
    Reflect.set(service, 'redis', fakeRedis);

    return { service, heartbeatFile, prisma, fakeRedis };
  }

  it('escribe el archivo de latido solo cuando Redis y PostgreSQL responden', async () => {
    const { service, heartbeatFile } = await createHarness({});

    await expect(service.beat()).resolves.toBe(true);
    const raw = await readFile(heartbeatFile, 'utf8');
    const parsed = JSON.parse(raw) as {
      readonly timestamp: number;
      readonly checks: { readonly redis: string; readonly database: string };
    };
    expect(Number.isFinite(parsed.timestamp)).toBe(true);
    expect(parsed.checks).toEqual({ redis: 'ok', database: 'ok' });
  });

  it('omite el latido cuando PostgreSQL falla aunque Redis responda', async () => {
    const { service, heartbeatFile } = await createHarness({ dbShouldFail: true });

    await expect(service.beat()).resolves.toBe(false);
    await expect(readFile(heartbeatFile, 'utf8')).rejects.toThrow();
  });

  it('omite el latido cuando Redis falla aunque PostgreSQL responda', async () => {
    const { service, heartbeatFile } = await createHarness({ redisShouldFail: true });

    await expect(service.beat()).resolves.toBe(false);
    await expect(readFile(heartbeatFile, 'utf8')).rejects.toThrow();
  });
});
