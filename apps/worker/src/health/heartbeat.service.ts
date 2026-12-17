import { rm, writeFile } from 'node:fs/promises';

import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Redis } from 'ioredis';

import type { WorkerEnv } from '../config/env.schema.js';
import { buildRedisConnectionOptions, WORKER_ENV } from '../config/worker-config.module.js';
import { WorkerPrismaService } from '../database/worker-prisma.service.js';

export interface WorkerHeartbeatPayload {
  readonly timestamp: number;
  readonly checks: {
    readonly redis: 'ok';
    readonly database: 'ok';
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timeout comprobando ${label} (${String(timeoutMs)}ms)`));
    }, timeoutMs);
    timer.unref();

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Latido del worker para el health check de Docker.
 *
 * Cada intervalo comprueba que tanto Redis como PostgreSQL responden dentro de
 * un tiempo acotado y, solo entonces, escribe la marca de tiempo estructurada
 * en WORKER_HEARTBEAT_FILE. `healthcheck.ts` considera el worker sano si el
 * archivo se actualizó recientemente con ambas dependencias operativas.
 */
@Injectable()
export class HeartbeatService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(HeartbeatService.name);
  private readonly redis: Redis;
  private timer: NodeJS.Timeout | undefined;
  private inFlight = false;

  constructor(
    @Inject(WORKER_ENV) private readonly env: WorkerEnv,
    private readonly prisma: WorkerPrismaService,
  ) {
    this.redis = new Redis({
      ...buildRedisConnectionOptions(env),
      lazyConnect: true,
      maxRetriesPerRequest: 1,
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.beat();
    this.timer = setInterval(() => void this.beat(), this.env.WORKER_HEARTBEAT_INTERVAL_MS);
  }

  async onApplicationShutdown(): Promise<void> {
    clearInterval(this.timer);
    await rm(this.env.WORKER_HEARTBEAT_FILE, { force: true });
    if (this.redis.status !== 'end' && this.redis.status !== 'wait') {
      await this.redis.quit();
    }
  }

  async beat(): Promise<boolean> {
    if (this.inFlight) {
      return false;
    }
    this.inFlight = true;
    const probeTimeoutMs = Math.min(this.env.WORKER_HEARTBEAT_INTERVAL_MS, 5_000);

    try {
      await Promise.all([
        withTimeout(
          (async () => {
            if (this.redis.status === 'wait') {
              await this.redis.connect();
            }
            await this.redis.ping();
          })(),
          probeTimeoutMs,
          'Redis',
        ),
        withTimeout(this.prisma.ping(), probeTimeoutMs, 'PostgreSQL'),
      ]);

      const payload: WorkerHeartbeatPayload = {
        timestamp: Date.now(),
        checks: {
          redis: 'ok',
          database: 'ok',
        },
      };
      await writeFile(this.env.WORKER_HEARTBEAT_FILE, JSON.stringify(payload), 'utf8');
      return true;
    } catch (error) {
      this.logger.warn(
        `Latido omitido: dependencia no disponible (${error instanceof Error ? error.message : 'error desconocido'})`,
      );
      return false;
    } finally {
      this.inFlight = false;
    }
  }
}
