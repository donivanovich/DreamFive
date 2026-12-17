import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import {
  expirePendingTransferOffers,
  simulateRoundForLeague,
  simulateScheduledMatchAndProgress,
} from '@dreamfive/database';
import { JOB_NAMES, QUEUE_NAMES, SOCKET_EVENTS } from '@dreamfive/shared';
import type { Job, Queue } from 'bullmq';
import type { Redis } from 'ioredis';

import { WorkerPrismaService } from '../database/worker-prisma.service.js';
import { RealtimePublisherService, WORKER_REDIS_CLIENT } from '../redis/worker-redis.module.js';
import type {
  SeasonRolloverJobData,
  SimulateMatchJobData,
  SimulateRoundJobData,
} from './job-payloads.js';
import { computeNextLeagueClock } from './simulation-clock.js';

@Processor(QUEUE_NAMES.simulation, { concurrency: 1 })
export class SimulationProcessor extends WorkerHost {
  private readonly logger = new Logger(SimulationProcessor.name);
  private readonly wallClockByLeague = new Map<string, number>();

  constructor(
    private readonly prisma: WorkerPrismaService,
    private readonly realtime: RealtimePublisherService,
    @InjectQueue(QUEUE_NAMES.simulation) private readonly simulationQueue: Queue,
    @InjectQueue(QUEUE_NAMES.seasons) private readonly seasonsQueue: Queue,
    @Inject(WORKER_REDIS_CLIENT) private readonly redis: Redis,
  ) {
    super();
  }

  async process(job: Job<unknown>): Promise<unknown> {
    if (job.name === JOB_NAMES.schedulerTick) {
      return this.handleSchedulerTick();
    }
    if (job.name === JOB_NAMES.simulateRound) {
      return this.handleSimulateRound(job.data as SimulateRoundJobData, job.id ?? undefined);
    }
    if (job.name === JOB_NAMES.simulateMatch) {
      return this.handleSimulateMatch(job.data as SimulateMatchJobData, job.id ?? undefined);
    }
    this.logger.warn(`Trabajo de simulación desconocido ignorado: ${job.name}`);
    return null;
  }

  private async readPreviousWallMsBatch(
    leagueIds: readonly string[],
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    const missingIds: string[] = [];

    for (const leagueId of leagueIds) {
      const cached = this.wallClockByLeague.get(leagueId);
      if (cached !== undefined) {
        result.set(leagueId, cached);
      } else {
        missingIds.push(leagueId);
      }
    }

    if (missingIds.length === 0) {
      return result;
    }

    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const keys = missingIds.map((leagueId) => `dreamfive:worker:clock-wall:${leagueId}`);
      const values = await this.redis.mget(...keys);
      for (let i = 0; i < missingIds.length; i += 1) {
        const raw = values[i];
        if (!raw) {
          continue;
        }
        const parsed = Number.parseInt(raw, 10);
        const leagueId = missingIds[i];
        if (leagueId && Number.isFinite(parsed)) {
          result.set(leagueId, parsed);
          this.wallClockByLeague.set(leagueId, parsed);
        }
      }
    } catch {
      // Mantiene seguimiento en memoria si Redis no aceptó el comando puntual.
    }

    return result;
  }

  private async persistWallMsBatch(leagueIds: readonly string[], nowMs: number): Promise<void> {
    if (leagueIds.length === 0) {
      return;
    }
    const activeSet = new Set(leagueIds);
    for (const cachedLeagueId of this.wallClockByLeague.keys()) {
      if (!activeSet.has(cachedLeagueId)) {
        this.wallClockByLeague.delete(cachedLeagueId);
      }
    }
    for (const leagueId of leagueIds) {
      this.wallClockByLeague.set(leagueId, nowMs);
    }

    try {
      if (this.redis.status === 'wait') {
        await this.redis.connect();
      }
      const pipeline = this.redis.pipeline();
      for (const leagueId of leagueIds) {
        pipeline.set(`dreamfive:worker:clock-wall:${leagueId}`, String(nowMs), 'EX', 7 * 24 * 3600);
      }
      await pipeline.exec();
    } catch {
      // Mantiene seguimiento en memoria si Redis no aceptó el comando puntual.
    }
  }

  private async publishRoundClosedEvents(leagueId: string, roundNumber: number): Promise<void> {
    const ts = new Date().toISOString();
    await Promise.all([
      this.realtime.publishLeagueEvent({
        leagueId,
        eventType: SOCKET_EVENTS.roundCompleted,
        roundNumber,
        timestamp: ts,
      }),
      this.realtime.publishLeagueEvent({
        leagueId,
        eventType: SOCKET_EVENTS.marketUpdated,
        roundNumber,
        timestamp: ts,
      }),
      this.realtime.publishLeagueEvent({
        leagueId,
        eventType: SOCKET_EVENTS.transferUpdated,
        roundNumber,
        timestamp: ts,
      }),
      this.realtime.publishLeagueEvent({
        leagueId,
        eventType: SOCKET_EVENTS.mailUpdated,
        roundNumber,
        timestamp: ts,
      }),
    ]);
  }

  private async enqueueAutoSeasonRollover(leagueId: string, seasonId: string): Promise<void> {
    await this.seasonsQueue.add(
      JOB_NAMES.seasonRollover,
      {
        leagueId,
        expectedSeasonId: seasonId,
      } satisfies SeasonRolloverJobData,
      {
        jobId: `rollover_${leagueId}_${seasonId}`,
        removeOnComplete: true,
        removeOnFail: { count: 10 },
      },
    );
  }

  private async handleSchedulerTick(): Promise<{ readonly scheduledMatchesQueued: number }> {
    const nowMs = Date.now();
    const nowDate = new Date(nowMs);
    const activeLeagues = await this.prisma.client.league.findMany({
      where: { status: 'ACTIVE' },
      include: {
        seasons: {
          where: { status: 'ACTIVE' },
          orderBy: { seasonNumber: 'desc' },
          take: 1,
        },
      },
    });

    const eligibleLeagues = activeLeagues.flatMap((league) => {
      const activeSeason = league.seasons[0];
      return activeSeason ? [{ league, activeSeason }] : [];
    });

    if (eligibleLeagues.length === 0) {
      this.wallClockByLeague.clear();
      return { scheduledMatchesQueued: 0 };
    }

    const activeLeagueIds = eligibleLeagues.map(({ league }) => league.id);
    const prevWallByLeague = await this.readPreviousWallMsBatch(activeLeagueIds);

    const nextClockByLeague = new Map<string, Date>();
    const clockUpdates: { readonly leagueId: string; readonly nextGameClock: Date }[] = [];

    for (const { league, activeSeason } of eligibleLeagues) {
      const prevWallMs = prevWallByLeague.get(league.id);
      const nextGameClock = computeNextLeagueClock({
        currentGameClockAt: league.gameClockAt,
        seasonStartedAt: activeSeason.startedAt,
        isAccelerated: league.isAccelerated,
        ...(prevWallMs !== undefined ? { prevWallMs } : {}),
        nowMs,
      });
      nextClockByLeague.set(league.id, nextGameClock);
      if (Math.abs(nextGameClock.getTime() - league.gameClockAt.getTime()) >= 500) {
        clockUpdates.push({ leagueId: league.id, nextGameClock });
      }
    }

    await this.persistWallMsBatch(activeLeagueIds, nowMs);

    if (clockUpdates.length > 0) {
      await this.prisma.client.$transaction(
        clockUpdates.map(({ leagueId, nextGameClock }) =>
          this.prisma.client.league.update({
            where: { id: leagueId },
            data: { gameClockAt: nextGameClock },
          }),
        ),
      );
      await Promise.all(
        clockUpdates.map(({ leagueId, nextGameClock }) =>
          this.realtime.publishLeagueEvent({
            leagueId,
            eventType: SOCKET_EVENTS.clockUpdated,
            timestamp: nextGameClock.toISOString(),
          }),
        ),
      );
    }

    const activeSeasonIds = eligibleLeagues.map(({ activeSeason }) => activeSeason.id);
    const leagueClocks = eligibleLeagues.map(
      ({ league }) => nextClockByLeague.get(league.id) ?? nowDate,
    );
    const [dueMatches, expiredOfferGroups] = await Promise.all([
      this.prisma.client.$queryRaw<{ readonly id: string; readonly leagueId: string }[]>`
        SELECT m.id, m.league_id AS "leagueId"
        FROM unnest(
          ${activeLeagueIds}::text[],
          ${activeSeasonIds}::text[],
          ${leagueClocks}::timestamptz[]
        ) AS l(league_id, season_id, game_clock)
        CROSS JOIN LATERAL (
          SELECT id, league_id
          FROM matches
          WHERE league_id = l.league_id
            AND season_id = l.season_id
            AND status = 'SCHEDULED'
            AND scheduled_at <= (l.game_clock AT TIME ZONE 'UTC')
          ORDER BY round_number ASC, scheduled_at ASC
          LIMIT 45
        ) AS m
        LIMIT 500
      `,
      this.prisma.client.transferOffer.groupBy({
        by: ['leagueId'],
        where: {
          leagueId: { in: activeLeagueIds },
          status: 'PENDING',
          expiresAt: { lte: nowDate },
        },
      }),
    ]);

    const matchJobs = dueMatches.map((match) => ({
      name: JOB_NAMES.simulateMatch,
      data: {
        leagueId: match.leagueId,
        matchId: match.id,
      } satisfies SimulateMatchJobData,
      opts: {
        jobId: `sim_match_${match.id}`,
        removeOnComplete: true,
        removeOnFail: { count: 20 },
      },
    }));

    if (matchJobs.length > 0) {
      await this.simulationQueue.addBulk(matchJobs);
    }

    for (const group of expiredOfferGroups) {
      const { expiredCount } = await expirePendingTransferOffers(this.prisma.client, {
        leagueId: group.leagueId,
        asOf: nowDate,
      });
      if (expiredCount > 0) {
        await this.realtime.publishLeagueEvent({
          leagueId: group.leagueId,
          eventType: SOCKET_EVENTS.transferUpdated,
          timestamp: new Date().toISOString(),
        });
      }
    }

    return { scheduledMatchesQueued: matchJobs.length };
  }

  private async handleSimulateRound(
    data: SimulateRoundJobData,
    bullJobId?: string,
  ): Promise<{ readonly matchesSimulated: number }> {
    const jobRecord = data.simJobId
      ? await this.prisma.client.simulationJob.update({
          where: { id: data.simJobId },
          data: { status: 'RUNNING', bullmqJobId: bullJobId ?? null },
        })
      : await this.prisma.client.simulationJob.create({
          data: {
            leagueId: data.leagueId,
            jobType: JOB_NAMES.simulateRound,
            targetRound: data.roundNumber,
            bullmqJobId: bullJobId ?? null,
            status: 'RUNNING',
            seed: `${data.leagueId}:r${String(data.roundNumber)}`,
          },
        });

    try {
      const result = await simulateRoundForLeague(this.prisma.client, {
        leagueId: data.leagueId,
        roundNumber: data.roundNumber,
      });

      await this.prisma.client.simulationJob.update({
        where: { id: jobRecord.id },
        data: {
          seasonId: result.seasonId,
          status: 'COMPLETED',
          finishedAt: new Date(),
        },
      });

      const ts = new Date().toISOString();
      await Promise.all([
        this.realtime.publishLeagueEvent({
          leagueId: data.leagueId,
          eventType: SOCKET_EVENTS.matchUpdated,
          roundNumber: result.roundNumber,
          timestamp: ts,
        }),
        this.realtime.publishLeagueEvent({
          leagueId: data.leagueId,
          eventType: SOCKET_EVENTS.standingsUpdated,
          roundNumber: result.roundNumber,
          timestamp: ts,
        }),
      ]);

      if (result.matchesSimulated > 0) {
        await this.publishRoundClosedEvents(data.leagueId, result.roundNumber);
      }

      if (result.seasonCompleted) {
        await this.enqueueAutoSeasonRollover(data.leagueId, result.seasonId);
      }

      return { matchesSimulated: result.matchesSimulated };
    } catch (error: unknown) {
      await this.prisma.client.simulationJob.update({
        where: { id: jobRecord.id },
        data: {
          status: 'FAILED',
          finishedAt: new Date(),
          errorMessage: error instanceof Error ? error.message : String(error),
        },
      });
      throw error;
    }
  }

  private async handleSimulateMatch(
    data: SimulateMatchJobData,
    bullJobId?: string,
  ): Promise<{ readonly homeScore: number; readonly awayScore: number }> {
    const jobRecord = data.simJobId
      ? await this.prisma.client.simulationJob.update({
          where: { id: data.simJobId },
          data: { status: 'RUNNING', bullmqJobId: bullJobId ?? null },
        })
      : await this.prisma.client.simulationJob.create({
          data: {
            leagueId: data.leagueId,
            jobType: JOB_NAMES.simulateMatch,
            targetMatchId: data.matchId,
            bullmqJobId: bullJobId ?? null,
            status: 'RUNNING',
            seed: `${data.leagueId}:m:${data.matchId}`,
          },
        });

    try {
      const outcome = await simulateScheduledMatchAndProgress(this.prisma.client, {
        leagueId: data.leagueId,
        matchId: data.matchId,
      });

      await this.prisma.client.simulationJob.update({
        where: { id: jobRecord.id },
        data: {
          seasonId: outcome.seasonId,
          targetRound: outcome.roundNumber,
          status: 'COMPLETED',
          finishedAt: new Date(),
        },
      });

      if (!outcome.alreadyCompleted) {
        const ts = new Date().toISOString();
        await Promise.all([
          this.realtime.publishLeagueEvent({
            leagueId: data.leagueId,
            eventType: SOCKET_EVENTS.matchUpdated,
            roundNumber: outcome.roundNumber,
            matchId: outcome.matchId,
            timestamp: ts,
          }),
          this.realtime.publishLeagueEvent({
            leagueId: data.leagueId,
            eventType: SOCKET_EVENTS.standingsUpdated,
            roundNumber: outcome.roundNumber,
            timestamp: ts,
          }),
        ]);
      }

      if (outcome.roundCompleted) {
        await this.publishRoundClosedEvents(data.leagueId, outcome.roundNumber);
      }

      if (outcome.seasonCompleted) {
        await this.enqueueAutoSeasonRollover(data.leagueId, outcome.seasonId);
      }

      return { homeScore: outcome.homeScore, awayScore: outcome.awayScore };
    } catch (error: unknown) {
      await this.prisma.client.simulationJob.update({
        where: { id: jobRecord.id },
        data: {
          status: 'FAILED',
          finishedAt: new Date(),
          errorMessage: error instanceof Error ? error.message : String(error),
        },
      });
      throw error;
    }
  }
}
