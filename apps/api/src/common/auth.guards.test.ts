import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { ADMIN_SIMULATION_EMAIL, type AuthUserDto } from '@dreamfive/shared';
import type { Redis } from 'ioredis';
import { describe, expect, it, vi } from 'vitest';

import { parseApiEnv } from '../config/env.schema.js';
import {
  AdminSimulationGuard,
  DevToolsGuard,
  RateLimitGuard,
  type SessionAuthGuard,
} from './auth.guards.js';

function createHttpContext(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
  } as unknown as ExecutionContext;
}

function makeUser(overrides: Partial<AuthUserDto> = {}): AuthUserDto {
  return {
    id: 'user-1',
    email: ADMIN_SIMULATION_EMAIL,
    role: 'ADMIN',
    username: 'Admin',
    tag: '#000001',
    initials: 'AD',
    avatarUrl: null,
    emailVerified: true,
    pendingEmail: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    preferences: {
      tradeAlerts: true,
      injuryAlerts: true,
      lineupReminder: true,
      compactTables: false,
      themeMode: 'dark',
      accentColor: 'orange',
      language: 'es',
    },
    ...overrides,
  };
}

const baseEnv = {
  NODE_ENV: 'development',
  API_CORS_ORIGINS: 'http://localhost:3000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db?schema=public',
  REDIS_HOST: 'localhost',
  REDIS_PASSWORD: 'a-very-long-redis-password',
};

describe('AdminSimulationGuard y DevToolsGuard', () => {
  const sessionGuard = {
    canActivate: vi.fn().mockResolvedValue(true),
  } as unknown as SessionAuthGuard;

  it('exige tanto role=ADMIN como correo autorizado en AdminSimulationGuard', async () => {
    const guard = new AdminSimulationGuard(sessionGuard);

    await expect(
      guard.canActivate(createHttpContext({ authUser: makeUser({ role: 'ADMIN' }) })),
    ).resolves.toBe(true);

    await expect(
      guard.canActivate(createHttpContext({ authUser: makeUser({ role: 'USER' }) })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      guard.canActivate(
        createHttpContext({
          authUser: makeUser({ role: 'ADMIN', email: 'other@dreamfive.local' }),
        }),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('bloquea DevToolsGuard cuando DEV_TOOLS_ENABLED=false o en producción', async () => {
    const disabledEnv = parseApiEnv({ ...baseEnv, DEV_TOOLS_ENABLED: 'false' });
    const disabledGuard = new DevToolsGuard(sessionGuard, disabledEnv);
    await expect(
      disabledGuard.canActivate(createHttpContext({ authUser: makeUser() })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const prodEnv = parseApiEnv({ ...baseEnv, NODE_ENV: 'production', DEV_TOOLS_ENABLED: 'false' });
    const prodGuard = new DevToolsGuard(sessionGuard, prodEnv);
    await expect(
      prodGuard.canActivate(createHttpContext({ authUser: makeUser() })),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const enabledEnv = parseApiEnv({ ...baseEnv, DEV_TOOLS_ENABLED: 'true' });
    const enabledGuard = new DevToolsGuard(sessionGuard, enabledEnv);
    await expect(
      enabledGuard.canActivate(createHttpContext({ authUser: makeUser() })),
    ).resolves.toBe(true);
  });
});

describe('RateLimitGuard', () => {
  it('ignora parámetros de consulta al construir la clave de rate-limit', async () => {
    const env = parseApiEnv(baseEnv);
    const incr = vi.fn().mockResolvedValue(1);
    const pexpire = vi.fn().mockResolvedValue(1);
    const redis = { incr, pexpire } as unknown as Redis;

    const guard = new RateLimitGuard(env, redis);
    await expect(
      guard.canActivate(createHttpContext({ ip: '127.0.0.1', url: '/auth/login?bypass=1' })),
    ).resolves.toBe(true);
    await expect(
      guard.canActivate(createHttpContext({ ip: '127.0.0.1', url: '/auth/login?bypass=2' })),
    ).resolves.toBe(true);

    expect(incr).toHaveBeenNthCalledWith(1, 'dreamfive:rl:127.0.0.1:/auth/login');
    expect(incr).toHaveBeenNthCalledWith(2, 'dreamfive:rl:127.0.0.1:/auth/login');
  });
});
