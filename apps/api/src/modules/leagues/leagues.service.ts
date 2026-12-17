import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  catchUpLeagueToCurrentTime,
  instantiateLeague,
  kickLeagueMember,
  leaveLeagueWithHandover,
  Prisma,
  transferLeaguePresidency,
} from '@dreamfive/database';
import {
  type AuthUserDto,
  type CreateLeagueInput,
  type LeagueAlertItemDto,
  type LeagueAlertsResponseDto,
  type LeagueCatchUpProgressDto,
  type LeagueRole,
  type LeagueRulesConfig,
  type LeagueSummaryDto,
  parseLeagueRulesConfig,
  type SeasonSummaryDto,
  SOCKET_EVENTS,
  type UpdateLeagueRulesInput,
} from '@dreamfive/shared';

import { PrismaService } from '../../database/prisma.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

export interface LeagueParticipantDto {
  readonly userId: string;
  readonly username: string;
  readonly tag: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  readonly role: LeagueRole;
  readonly leagueTeamId: string;
  readonly teamName: string;
  readonly teamCode: string;
  readonly rank: number;
  readonly fantasyPoints: number;
  readonly wins: number;
  readonly losses: number;
}

export interface LeagueDetailDto {
  readonly league: LeagueSummaryDto;
  readonly season: SeasonSummaryDto;
  readonly members: readonly LeagueParticipantDto[];
  readonly rules: LeagueRulesConfig;
}

@Injectable()
export class LeaguesService {
  private readonly logger = new Logger(LeaguesService.name);
  private readonly catchUpProgressByLeague = new Map<string, LeagueCatchUpProgressDto>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async listUserLeagues(userId: string): Promise<readonly LeagueSummaryDto[]> {
    const memberships = await this.prisma.client.leagueMember.findMany({
      where: { userId },
      include: {
        team: true,
        league: {
          include: {
            seasons: {
              orderBy: { seasonNumber: 'desc' },
              take: 1,
            },
            _count: {
              select: { members: true },
            },
          },
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    const summaries: LeagueSummaryDto[] = [];
    for (const m of memberships) {
      const season = m.league.seasons[0];
      if (!season) {
        continue;
      }
      const standing = await this.prisma.client.standing.findUnique({
        where: {
          leagueId_seasonId_leagueTeamId: {
            leagueId: m.leagueId,
            seasonId: season.id,
            leagueTeamId: m.leagueTeamId,
          },
        },
      });

      summaries.push({
        id: m.league.id,
        name: m.league.name,
        status: m.league.status,
        marketMode: m.league.marketMode,
        userRole: m.role,
        participantsCount: m.league._count.members,
        maxParticipants: m.league.maxParticipants,
        seasonNumber: season.seasonNumber,
        seasonName: season.name,
        currentRoundNumber: season.currentRoundNumber,
        totalRounds: season.totalRounds,
        gameClockAt: m.league.gameClockAt.toISOString(),
        userTeamId: m.team.id,
        userTeamName: m.team.name,
        userTeamCode: m.team.code,
        userRank: standing?.rank ?? m.team.rank,
        userTotalFp: standing?.fantasyPoints ?? m.team.totalFantasyPoints,
        userLastRoundFp: standing?.lastRoundFp ?? 0,
        userAvgFp: standing?.avgFp ?? 0,
        userBudgetMillions: m.team.budgetMillions,
        catchUpProgress: this.catchUpProgressByLeague.get(m.league.id) ?? null,
      });
    }

    return summaries;
  }

  private emitCatchUpRealtimeEvents(leagueId: string, roundNumber?: number): void {
    const timestamp = new Date().toISOString();
    const events = [
      SOCKET_EVENTS.roundCompleted,
      SOCKET_EVENTS.standingsUpdated,
      SOCKET_EVENTS.marketUpdated,
      SOCKET_EVENTS.mailUpdated,
      SOCKET_EVENTS.clockUpdated,
    ] as const;
    for (const eventType of events) {
      this.realtime.emitLeagueEvent({
        leagueId,
        eventType,
        ...(roundNumber !== undefined ? { roundNumber } : {}),
        timestamp,
      });
    }
  }

  private startBackgroundCatchUp(leagueId: string, asOf: Date): void {
    void catchUpLeagueToCurrentTime(this.prisma.client, {
      leagueId,
      asOf,
      onProgress: (progress) => {
        this.catchUpProgressByLeague.set(leagueId, {
          inProgress: true,
          ...progress,
        });
        this.emitCatchUpRealtimeEvents(leagueId, progress.currentRoundNumber);
      },
    })
      .then((result) => {
        this.logger.log(
          `Puesta al día completada para liga ${leagueId}: ${String(result.roundsCompleted)} jornadas, ${String(result.matchesSimulated)} partidos hasta ${result.gameClockAt}`,
        );
      })
      .catch((error: unknown) => {
        this.logger.error(
          `Error en la puesta al día asíncrona de la liga ${leagueId}: ${error instanceof Error ? error.message : String(error)}`,
        );
      })
      .finally(() => {
        this.catchUpProgressByLeague.delete(leagueId);
        this.emitCatchUpRealtimeEvents(leagueId);
      });
  }

  async createLeague(
    userId: string,
    input: CreateLeagueInput,
  ): Promise<{
    readonly leagueId: string;
    readonly assignedTeamId: string;
    readonly assignedTeamCode: string;
    readonly summary: LeagueSummaryDto;
  }> {
    const existingPresidency = await this.prisma.client.league.findFirst({
      where: { presidentUserId: userId, status: 'ACTIVE' },
      select: { id: true, name: true },
    });

    if (existingPresidency) {
      throw new ConflictException(
        `Solo puedes ser presidente de una liga activa a la vez (actualmente presides "${existingPresidency.name}").`,
      );
    }

    try {
      const created = await instantiateLeague(this.prisma.client, {
        name: input.name.trim(),
        presidentUserId: userId,
        marketMode: 'LEAGUE_ISOLATED',
      });

      if (process.env['NODE_ENV'] !== 'test') {
        const asOf = new Date();
        const dueMatches = await this.prisma.client.match.findMany({
          where: {
            leagueId: created.leagueId,
            seasonId: created.seasonId,
            status: 'SCHEDULED',
            scheduledAt: { lte: asOf },
          },
          select: { roundNumber: true },
        });

        if (dueMatches.length > 0) {
          const targetRounds = new Set(dueMatches.map((m) => m.roundNumber)).size;
          this.catchUpProgressByLeague.set(created.leagueId, {
            inProgress: true,
            completedRounds: 0,
            targetRounds,
            matchesSimulated: 0,
            totalDueMatches: dueMatches.length,
            percent: 0,
            currentRoundNumber: 0,
          });
          this.startBackgroundCatchUp(created.leagueId, asOf);
        } else {
          await this.prisma.client.league.updateMany({
            where: { id: created.leagueId, gameClockAt: { lt: asOf } },
            data: { gameClockAt: asOf },
          });
        }
      }

      const list = await this.listUserLeagues(userId);
      const summary = list.find((l) => l.id === created.leagueId);
      if (!summary) {
        throw new Error('No se pudo recuperar el resumen de la liga recién creada.');
      }

      return {
        leagueId: created.leagueId,
        assignedTeamId: created.assignedTeamId,
        assignedTeamCode: created.assignedTeamCode,
        summary,
      };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya eres presidente de otra liga activa.');
      }
      throw error;
    }
  }

  async getLeagueDetail(leagueId: string, userId: string): Promise<LeagueDetailDto> {
    const summaries = await this.listUserLeagues(userId);
    const leagueSummary = summaries.find((l) => l.id === leagueId);
    if (!leagueSummary) {
      throw new NotFoundException('Liga no encontrada o sin acceso.');
    }

    const [leagueRow, activeSeason] = await Promise.all([
      this.prisma.client.league.findUnique({
        where: { id: leagueId },
        select: { rulesConfigJson: true },
      }),
      this.prisma.client.season.findFirst({
        where: { leagueId },
        orderBy: { seasonNumber: 'desc' },
      }),
    ]);
    if (!activeSeason) {
      throw new NotFoundException('Temporada activa no encontrada.');
    }

    const members = await this.prisma.client.leagueMember.findMany({
      where: { leagueId },
      include: {
        user: { include: { profile: true } },
        team: true,
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });

    const seasonDto: SeasonSummaryDto = {
      id: activeSeason.id,
      seasonNumber: activeSeason.seasonNumber,
      name: activeSeason.name,
      calendarYear: activeSeason.calendarYear,
      calendarMonth: activeSeason.calendarMonth,
      daysInMonth: activeSeason.daysInMonth,
      totalRounds: activeSeason.totalRounds,
      currentRoundNumber: activeSeason.currentRoundNumber,
      status: activeSeason.status,
      startedAt: activeSeason.startedAt.toISOString(),
      endedAt: activeSeason.endedAt?.toISOString() ?? null,
    };

    const participantDtos: LeagueParticipantDto[] = members.map((m) => ({
      userId: m.userId,
      username: m.user.profile?.username ?? m.user.email,
      tag: m.user.profile?.tag ?? '#000000',
      initials: m.user.profile?.initials ?? 'D5',
      avatarUrl: m.user.profile?.avatarUrl ?? null,
      role: m.role,
      leagueTeamId: m.leagueTeamId,
      teamName: m.team.name,
      teamCode: m.team.code,
      rank: m.team.rank,
      fantasyPoints: m.team.totalFantasyPoints,
      wins: m.team.wins,
      losses: m.team.losses,
    }));

    return {
      league: leagueSummary,
      season: {
        ...seasonDto,
        phase: activeSeason.phase,
        championTeamId: activeSeason.championTeamId,
      },
      members: participantDtos,
      rules: parseLeagueRulesConfig(leagueRow?.rulesConfigJson),
    };
  }

  async updateLeagueRules(leagueId: string, input: UpdateLeagueRulesInput) {
    const existing = await this.prisma.client.league.findUnique({
      where: { id: leagueId },
      select: { marketMode: true, rulesConfigJson: true },
    });
    if (!existing) {
      throw new NotFoundException('Liga no encontrada.');
    }

    const currentRules = parseLeagueRulesConfig(existing.rulesConfigJson);
    const nextRules: LeagueRulesConfig = {
      ...currentRules,
      ...(input.playoffsEnabled !== undefined ? { playoffsEnabled: input.playoffsEnabled } : {}),
      ...(input.autoSubEnabled !== undefined ? { autoSubEnabled: input.autoSubEnabled } : {}),
      ...(input.autoSubOnQuestionable !== undefined
        ? { autoSubOnQuestionable: input.autoSubOnQuestionable }
        : {}),
      ...(input.maxTrainingSlots !== undefined ? { maxTrainingSlots: input.maxTrainingSlots } : {}),
      ...(input.minTradeValuePercent !== undefined
        ? { minTradeValuePercent: input.minTradeValuePercent }
        : {}),
      ...(input.tradeRejectionLockMatches !== undefined
        ? { tradeRejectionLockMatches: input.tradeRejectionLockMatches }
        : {}),
      ...(input.tradeAcquiredLockMatches !== undefined
        ? { tradeAcquiredLockMatches: input.tradeAcquiredLockMatches }
        : {}),
      ...(input.maxCounterofferDepth !== undefined
        ? { maxCounterofferDepth: input.maxCounterofferDepth }
        : {}),
      ...(input.winRewardPerDp !== undefined ? { winRewardPerDp: input.winRewardPerDp } : {}),
      ...(input.waiversEnabled !== undefined ? { waiversEnabled: input.waiversEnabled } : {}),
      ...(input.tacticsEnabled !== undefined ? { tacticsEnabled: input.tacticsEnabled } : {}),
      rulesVersion: currentRules.rulesVersion + 1,
    };

    const updated = await this.prisma.client.league.update({
      where: { id: leagueId },
      data: {
        ...(input.marketMode ? { marketMode: input.marketMode } : {}),
        rulesConfigJson: nextRules as unknown as Prisma.InputJsonValue,
      },
      select: { id: true, marketMode: true, rulesConfigJson: true },
    });

    this.realtime.emitLeagueEvent({
      leagueId,
      eventType: SOCKET_EVENTS.leagueUpdated,
      timestamp: new Date().toISOString(),
    });

    return {
      leagueId: updated.id,
      marketMode: updated.marketMode,
      rules: parseLeagueRulesConfig(updated.rulesConfigJson),
    };
  }

  async leaveLeague(leagueId: string, userId: string, successorUserId?: string) {
    try {
      return await leaveLeagueWithHandover(this.prisma.client, {
        leagueId,
        userId,
        ...(successorUserId ? { successorUserId } : {}),
      });
    } catch (error: unknown) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo abandonar la liga.',
      );
    }
  }

  async kickMember(leagueId: string, presidentUserId: string, targetUserId: string) {
    try {
      return await kickLeagueMember(this.prisma.client, {
        leagueId,
        presidentUserId,
        targetUserId,
      });
    } catch (error: unknown) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo expulsar al miembro.',
      );
    }
  }

  async transferPresidency(
    leagueId: string,
    currentPresidentUserId: string,
    newPresidentUserId: string,
  ) {
    try {
      return await transferLeaguePresidency(this.prisma.client, {
        leagueId,
        currentPresidentUserId,
        newPresidentUserId,
      });
    } catch (error: unknown) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'No se pudo transferir la presidencia.',
      );
    }
  }

  async getActionableAlerts(
    leagueId: string,
    leagueTeamId: string,
    user: AuthUserDto,
  ): Promise<LeagueAlertsResponseDto> {
    const prefs = user.preferences;
    const nowIso = new Date().toISOString();
    const items: LeagueAlertItemDto[] = [];

    const [pendingOffers, activeSeason] = await Promise.all([
      prefs.tradeAlerts
        ? this.prisma.client.transferOffer.findMany({
            where: { leagueId, receivingTeamId: leagueTeamId, status: 'PENDING' },
            include: { proposingTeam: { select: { name: true, code: true } } },
            orderBy: { createdAt: 'desc' },
            take: 10,
          })
        : Promise.resolve([]),
      this.prisma.client.season.findFirst({
        where: { leagueId, status: 'ACTIVE' },
        orderBy: { seasonNumber: 'desc' },
      }),
    ]);

    for (const offer of pendingOffers) {
      items.push({
        id: `trade-${offer.id}`,
        type: 'TRADE',
        severity: 'info',
        title: `Oferta de ${offer.proposingTeam.code}`,
        message: `${offer.proposingTeam.name} te ha enviado una propuesta de traspaso pendiente.`,
        actionPath: '/transfers',
        createdAt: offer.createdAt.toISOString(),
      });
    }

    if (activeSeason) {
      const nextRound = Math.min(activeSeason.totalRounds, activeSeason.currentRoundNumber + 1);
      const lineup = await this.prisma.client.lineup.findUnique({
        where: {
          leagueId_seasonId_leagueTeamId_roundNumber: {
            leagueId,
            seasonId: activeSeason.id,
            leagueTeamId,
            roundNumber: nextRound,
          },
        },
      });

      const starterIds = lineup
        ? [
            lineup.pgPlayerId,
            lineup.sgPlayerId,
            lineup.sfPlayerId,
            lineup.pfPlayerId,
            lineup.cPlayerId,
          ].filter((id): id is string => Boolean(id))
        : [];

      if (prefs.injuryAlerts && starterIds.length > 0) {
        const unavailableStarters = await this.prisma.client.playerInstance.findMany({
          where: {
            leagueId,
            id: { in: starterIds },
            status: { in: ['INJURED', 'SUSPENDED', 'QUESTIONABLE'] },
          },
          select: { id: true, name: true, position: true, status: true, gamesOutRemaining: true },
        });
        for (const p of unavailableStarters) {
          items.push({
            id: `injury-${p.id}`,
            type: 'INJURY',
            severity: p.status === 'QUESTIONABLE' ? 'warning' : 'danger',
            title: `${p.name} (${p.position})`,
            message:
              p.status === 'QUESTIONABLE'
                ? 'Titular marcado como duda para la próxima jornada.'
                : `Titular no disponible (${String(p.gamesOutRemaining)}p fuera). Revisa tu alineación o suplentes.`,
            actionPath: '/lineup',
            createdAt: nowIso,
          });
        }
      }

      if (prefs.lineupReminder && (!lineup || starterIds.length < 5 || !lineup.isLocked)) {
        const nextMatch = await this.prisma.client.match.findFirst({
          where: {
            leagueId,
            seasonId: activeSeason.id,
            roundNumber: nextRound,
            status: 'SCHEDULED',
            OR: [{ homeTeamId: leagueTeamId }, { awayTeamId: leagueTeamId }],
          },
          select: { scheduledAt: true },
        });
        if (nextMatch) {
          items.push({
            id: `lineup-r${String(nextRound)}`,
            type: 'LINEUP',
            severity: starterIds.length < 5 ? 'danger' : 'warning',
            title: `Jornada ${String(nextRound)} abierta`,
            message:
              starterIds.length < 5
                ? 'Tu quinteto titular está incompleto antes del cierre de jornada.'
                : 'Alineación abierta: confirma tus 5 titulares y suplentes antes del cierre.',
            actionPath: '/lineup',
            createdAt: nextMatch.scheduledAt.toISOString(),
          });
        }
      }
    }

    const trade = items.filter((i) => i.type === 'TRADE').length;
    const injury = items.filter((i) => i.type === 'INJURY').length;
    const lineup = items.filter((i) => i.type === 'LINEUP').length;

    return {
      items,
      counts: {
        trade,
        injury,
        lineup,
        total: items.length,
      },
    };
  }
}
