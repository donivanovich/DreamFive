import { Injectable } from '@nestjs/common';
import {
  type LeagueAnalyticsDto,
  parseLeagueRulesConfig,
  POSITIONS,
  type Position,
} from '@dreamfive/shared';

import { toPlayerInstanceDto } from '../../common/dto-mappers.js';
import { PrismaService } from '../../database/prisma.service.js';

@Injectable()
export class StatisticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getLeagueStatistics(leagueId: string, callerTeamId?: string, seasonId?: string) {
    const [league, season, callerTeam] = await Promise.all([
      this.prisma.client.league.findUnique({
        where: { id: leagueId },
        select: { rulesConfigJson: true },
      }),
      seasonId
        ? this.prisma.client.season.findFirst({ where: { id: seasonId, leagueId } })
        : this.prisma.client.season.findFirst({
            where: { leagueId, status: 'ACTIVE' },
            orderBy: { seasonNumber: 'desc' },
          }),
      callerTeamId
        ? this.prisma.client.leagueTeam.findFirst({
            where: { id: callerTeamId, leagueId },
            select: { tacticalPlan: true },
          })
        : Promise.resolve(null),
    ]);

    const [
      topFantasyRows,
      topScorerRows,
      topRebounderRows,
      topPlaymakerRows,
      unavailablePlayers,
      completedMatchesCount,
      scheduledMatchesCount,
      defAggRows,
      userScores,
    ] = await Promise.all([
      this.prisma.client.playerInstance.findMany({
        where: { leagueId, isRetired: false },
        include: { currentTeam: { select: { name: true, code: true } } },
        orderBy: [{ seasonFantasyPoints: 'desc' }, { overallRating: 'desc' }],
        take: 15,
      }),
      this.prisma.client.playerInstance.findMany({
        where: { leagueId, isRetired: false },
        include: { currentTeam: { select: { name: true, code: true } } },
        orderBy: [{ seasonPtsAvg: 'desc' }, { overallRating: 'desc' }],
        take: 10,
      }),
      this.prisma.client.playerInstance.findMany({
        where: { leagueId, isRetired: false },
        include: { currentTeam: { select: { name: true, code: true } } },
        orderBy: [{ seasonRebAvg: 'desc' }, { overallRating: 'desc' }],
        take: 10,
      }),
      this.prisma.client.playerInstance.findMany({
        where: { leagueId, isRetired: false },
        include: { currentTeam: { select: { name: true, code: true } } },
        orderBy: [{ seasonAstAvg: 'desc' }, { overallRating: 'desc' }],
        take: 10,
      }),
      this.prisma.client.playerInstance.findMany({
        where: {
          leagueId,
          isRetired: false,
          status: { in: ['INJURED', 'SUSPENDED', 'QUESTIONABLE'] },
        },
        include: { currentTeam: { select: { name: true, code: true } } },
        orderBy: [{ gamesOutRemaining: 'desc' }, { overallRating: 'desc' }],
        take: 30,
      }),
      season
        ? this.prisma.client.match.count({
            where: { leagueId, seasonId: season.id, status: 'FINAL' },
          })
        : Promise.resolve(0),
      season
        ? this.prisma.client.match.count({
            where: { leagueId, seasonId: season.id, status: 'SCHEDULED' },
          })
        : Promise.resolve(0),
      season
        ? this.prisma.client.playerMatchStat.groupBy({
            by: ['playerInstanceId'],
            where: { leagueId, seasonId: season.id, minutes: { gt: 0 } },
            _sum: { stl: true, blk: true },
          })
        : Promise.resolve([]),
      season && callerTeamId
        ? this.prisma.client.fantasyScore.findMany({
            where: { leagueId, seasonId: season.id, leagueTeamId: callerTeamId },
            orderBy: { roundNumber: 'asc' },
          })
        : Promise.resolve([]),
    ]);

    // Líderes defensivos (robos + tapones)
    const defPlayerIds = defAggRows
      .map((r) => ({
        playerInstanceId: r.playerInstanceId,
        stlTotal: r._sum.stl ?? 0,
        blkTotal: r._sum.blk ?? 0,
        defScore: (r._sum.stl ?? 0) + (r._sum.blk ?? 0),
      }))
      .sort((a, b) => b.defScore - a.defScore)
      .slice(0, 10);

    const defPlayers =
      defPlayerIds.length > 0
        ? await this.prisma.client.playerInstance.findMany({
            where: { id: { in: defPlayerIds.map((d) => d.playerInstanceId) } },
            include: { currentTeam: { select: { code: true } } },
          })
        : [];
    const defPlayerById = new Map(defPlayers.map((p) => [p.id, p]));

    const leadersByDefense = defPlayerIds.flatMap((row) => {
      const p = defPlayerById.get(row.playerInstanceId);
      if (!p) return [];
      return [
        {
          playerId: p.id,
          name: p.name,
          position: p.position,
          teamCode: p.currentTeam.code,
          stlTotal: row.stlTotal,
          blkTotal: row.blkTotal,
          defScore: row.defScore,
        },
      ];
    });

    // Aportación por posición del equipo del mánager
    const posTotals = new Map<Position, number>(POSITIONS.map((p) => [p, 0]));
    for (const sc of userScores) {
      if (sc.breakdownJson && typeof sc.breakdownJson === 'object') {
        const bd = sc.breakdownJson as Record<string, { fp?: number }>;
        for (const pos of POSITIONS) {
          const val = bd[pos]?.fp;
          if (typeof val === 'number' && Number.isFinite(val)) {
            posTotals.set(pos, (posTotals.get(pos) ?? 0) + val);
          }
        }
      }
    }
    const grandPosTotal = [...posTotals.values()].reduce((acc, v) => acc + Math.max(0, v), 0);
    const userPositionalContribution = POSITIONS.map((pos) => {
      const totalFp = Math.round((posTotals.get(pos) ?? 0) * 10) / 10;
      const sharePercent =
        grandPosTotal > 0 ? Math.round((Math.max(0, totalFp) / grandPosTotal) * 1000) / 10 : 0;
      return { position: pos, totalFp, sharePercent };
    });

    const topFantasy = topFantasyRows.map(toPlayerInstanceDto);
    const topScorers = topScorerRows.map(toPlayerInstanceDto);
    const topRebounders = topRebounderRows.map(toPlayerInstanceDto);
    const topPlaymakers = topPlaymakerRows.map(toPlayerInstanceDto);
    const medicalReportFull = unavailablePlayers.map(toPlayerInstanceDto);

    const analytics: LeagueAnalyticsDto = {
      seasonId: season?.id ?? '',
      seasonName: season?.name ?? '',
      leadersByFp: topFantasy,
      leadersByPts: topScorers,
      leadersByReb: topRebounders,
      leadersByAst: topPlaymakers,
      leadersByDefense,
      medicalReport: unavailablePlayers.map((p) => ({
        playerId: p.id,
        name: p.name,
        position: p.position,
        teamCode: p.currentTeam.code,
        status: p.status,
        statusNote: p.statusNote,
        gamesOutRemaining: p.gamesOutRemaining,
      })),
      userTeamRoundTrend: userScores.map((s) => ({
        roundNumber: s.roundNumber,
        totalFp: s.totalFp,
      })),
      userPositionalContribution,
      tacticalPlan: callerTeam?.tacticalPlan ?? 'BALANCED',
      rules: parseLeagueRulesConfig(league?.rulesConfigJson),
    };

    return {
      summary: {
        currentRoundNumber: season?.currentRoundNumber ?? 0,
        totalRounds: season?.totalRounds ?? 58,
        completedMatchesCount,
        scheduledMatchesCount,
        unavailableCount: unavailablePlayers.length,
      },
      topFantasy,
      topScorers,
      topRebounders,
      topPlaymakers,
      medicalReport: medicalReportFull,
      analytics,
    };
  }
}
