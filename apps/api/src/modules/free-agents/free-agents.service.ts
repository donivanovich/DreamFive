import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ensureFreeAgentPoolSeededInTx, signFreeAgentAtomic } from '@dreamfive/database';
import {
  type FreeAgentDto,
  parseLeagueRulesConfig,
  type Position,
  type SignFreeAgentInput,
  SOCKET_EVENTS,
  type WaiverClaimDto,
} from '@dreamfive/shared';

import { PrismaService } from '../../database/prisma.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

@Injectable()
export class FreeAgentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async listFreeAgents(
    leagueId: string,
    callerTeamId: string,
    position?: Position,
  ): Promise<{
    readonly waiversEnabled: boolean;
    readonly userBudgetMillions: number;
    readonly freeAgents: readonly FreeAgentDto[];
    readonly recentClaims: readonly WaiverClaimDto[];
  }> {
    const [league, team] = await Promise.all([
      this.prisma.client.league.findUnique({
        where: { id: leagueId },
        select: { id: true, simulationSeed: true, rulesConfigJson: true },
      }),
      this.prisma.client.leagueTeam.findFirst({
        where: { id: callerTeamId, leagueId },
        select: { budgetMillions: true },
      }),
    ]);

    if (!league || !team) {
      throw new NotFoundException('Liga o franquicia no encontrada.');
    }

    const rules = parseLeagueRulesConfig(league.rulesConfigJson);
    await this.prisma.client.$transaction(async (tx) => {
      await ensureFreeAgentPoolSeededInTx(tx, {
        leagueId: league.id,
        simulationSeed: league.simulationSeed,
      });
    });

    const [agentRows, claimRows] = await Promise.all([
      this.prisma.client.freeAgent.findMany({
        where: {
          leagueId,
          isSigned: false,
          ...(position ? { position } : {}),
        },
        orderBy: [{ overallRating: 'desc' }, { priceMillions: 'desc' }],
      }),
      this.prisma.client.waiverClaim.findMany({
        where: { leagueId },
        include: { freeAgent: { select: { name: true, position: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      waiversEnabled: rules.waiversEnabled,
      userBudgetMillions: team.budgetMillions,
      freeAgents: agentRows.map((a) => ({
        id: a.id,
        name: a.name,
        initials: a.initials,
        position: a.position,
        role: a.role,
        age: a.age,
        priceMillions: a.priceMillions,
        overallRating: a.overallRating,
        offense: a.offense,
        defense: a.defense,
        playmaking: a.playmaking,
        rebounding: a.rebounding,
        athleticism: a.athleticism,
        iq: a.iq,
        listedAt: a.listedAt.toISOString(),
      })),
      recentClaims: claimRows.map((c) => ({
        id: c.id,
        freeAgentId: c.freeAgentId,
        freeAgentName: c.freeAgent.name,
        freeAgentPosition: c.freeAgent.position,
        dropPlayerInstanceId: c.dropPlayerInstanceId,
        bidMillions: c.bidMillions,
        status: c.status,
        createdAt: c.createdAt.toISOString(),
      })),
    };
  }

  async signFreeAgent(params: {
    readonly leagueId: string;
    readonly leagueTeamId: string;
    readonly freeAgentId: string;
    readonly input: SignFreeAgentInput;
  }) {
    try {
      const result = await signFreeAgentAtomic(this.prisma.client, {
        leagueId: params.leagueId,
        leagueTeamId: params.leagueTeamId,
        freeAgentId: params.freeAgentId,
        dropPlayerInstanceId: params.input.dropPlayerInstanceId,
        ...(params.input.bidMillions !== undefined
          ? { bidMillions: params.input.bidMillions }
          : {}),
      });

      const ts = new Date().toISOString();
      for (const eventType of [
        SOCKET_EVENTS.waiverUpdated,
        SOCKET_EVENTS.marketUpdated,
        SOCKET_EVENTS.mailUpdated,
      ] as const) {
        this.realtime.emitLeagueEvent({
          leagueId: params.leagueId,
          eventType,
          timestamp: ts,
        });
      }

      return result;
    } catch (error: unknown) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo fichar al agente libre.',
      );
    }
  }
}
