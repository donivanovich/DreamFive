import { Injectable, NotFoundException } from '@nestjs/common';
import { advanceSeasonForLeague } from '@dreamfive/database';
import {
  type LeagueRecordsArchiveDto,
  parseLeagueRulesConfig,
  type PlayoffBracketDto,
  type PlayoffBracketMatchDto,
  type SeasonSummaryDto,
  SOCKET_EVENTS,
} from '@dreamfive/shared';

import { PrismaService } from '../../database/prisma.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

@Injectable()
export class SeasonsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async listSeasons(leagueId: string): Promise<readonly SeasonSummaryDto[]> {
    const [seasons, teams] = await Promise.all([
      this.prisma.client.season.findMany({
        where: { leagueId },
        orderBy: { seasonNumber: 'desc' },
      }),
      this.prisma.client.leagueTeam.findMany({
        where: { leagueId },
        select: { id: true, name: true, code: true },
      }),
    ]);
    const teamById = new Map(teams.map((t) => [t.id, t]));

    return seasons.map((s) => {
      const champ = s.championTeamId ? teamById.get(s.championTeamId) : undefined;
      return {
        id: s.id,
        seasonNumber: s.seasonNumber,
        name: s.name,
        calendarYear: s.calendarYear,
        calendarMonth: s.calendarMonth,
        daysInMonth: s.daysInMonth,
        totalRounds: s.totalRounds,
        currentRoundNumber: s.currentRoundNumber,
        status: s.status,
        phase: s.phase,
        championTeamId: s.championTeamId,
        championTeamName: champ?.name ?? null,
        championTeamCode: champ?.code ?? null,
        startedAt: s.startedAt.toISOString(),
        endedAt: s.endedAt?.toISOString() ?? null,
      };
    });
  }

  async getPlayoffBracket(leagueId: string, seasonId?: string): Promise<PlayoffBracketDto> {
    const [league, season] = await Promise.all([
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
    ]);

    if (!season) {
      throw new NotFoundException('Temporada no encontrada.');
    }

    const rules = parseLeagueRulesConfig(league?.rulesConfigJson);
    const [matches, standings] = await Promise.all([
      this.prisma.client.match.findMany({
        where: {
          leagueId,
          seasonId: season.id,
          stage: { in: ['PLAYOFF_QF', 'PLAYOFF_SF', 'PLAYOFF_FINAL'] },
        },
        include: {
          homeTeam: { select: { id: true, name: true, code: true } },
          awayTeam: { select: { id: true, name: true, code: true } },
        },
        orderBy: [{ roundNumber: 'asc' }, { bracketSlot: 'asc' }],
      }),
      this.prisma.client.standing.findMany({
        where: { leagueId, seasonId: season.id },
        select: { leagueTeamId: true, rank: true },
      }),
    ]);

    const seedByTeamId = new Map(standings.map((s) => [s.leagueTeamId, s.rank]));
    const mapMatch = (m: (typeof matches)[number]): PlayoffBracketMatchDto => ({
      matchId: m.id,
      stage: m.stage,
      roundNumber: m.roundNumber,
      bracketSlot: m.bracketSlot ?? 1,
      status: m.status,
      scheduledAt: m.scheduledAt.toISOString(),
      homeTeamId: m.homeTeam.id,
      homeTeamName: m.homeTeam.name,
      homeTeamCode: m.homeTeam.code,
      homeSeed: seedByTeamId.get(m.homeTeam.id) ?? null,
      homeScore: m.homeScore,
      awayTeamId: m.awayTeam.id,
      awayTeamName: m.awayTeam.name,
      awayTeamCode: m.awayTeam.code,
      awaySeed: seedByTeamId.get(m.awayTeam.id) ?? null,
      awayScore: m.awayScore,
      winnerTeamId:
        m.status === 'FINAL'
          ? (m.homeScore ?? 0) >= (m.awayScore ?? 0)
            ? m.homeTeam.id
            : m.awayTeam.id
          : null,
    });

    const champTeam = season.championTeamId
      ? await this.prisma.client.leagueTeam.findUnique({
          where: { id: season.championTeamId },
          select: { id: true, name: true, code: true },
        })
      : null;

    return {
      seasonId: season.id,
      seasonName: season.name,
      phase: season.phase,
      playoffsEnabled: rules.playoffsEnabled,
      championTeamId: champTeam?.id ?? null,
      championTeamName: champTeam?.name ?? null,
      championTeamCode: champTeam?.code ?? null,
      quarterfinals: matches.filter((m) => m.stage === 'PLAYOFF_QF').map(mapMatch),
      semifinals: matches.filter((m) => m.stage === 'PLAYOFF_SF').map(mapMatch),
      final: matches.filter((m) => m.stage === 'PLAYOFF_FINAL').map(mapMatch)[0] ?? null,
    };
  }

  async getLeagueRecordsArchive(leagueId: string): Promise<LeagueRecordsArchiveDto> {
    const [seasons, awardRows, bestRoundScore, playerAgg] = await Promise.all([
      this.listSeasons(leagueId),
      this.prisma.client.seasonAward.findMany({
        where: { leagueId },
        include: {
          season: { select: { seasonNumber: true, name: true } },
          player: { select: { name: true, position: true } },
          team: { select: { name: true, code: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
      }),
      this.prisma.client.fantasyScore.findFirst({
        where: { leagueId },
        include: {
          season: { select: { name: true } },
          team: { select: { name: true, code: true } },
        },
        orderBy: { totalFp: 'desc' },
      }),
      this.prisma.client.playerMatchStat.groupBy({
        by: ['playerInstanceId'],
        where: { leagueId, minutes: { gt: 0 } },
        _count: { _all: true },
        _sum: { fantasyPoints: true },
      }),
    ]);

    const topAgg = playerAgg
      .map((row) => ({
        playerInstanceId: row.playerInstanceId,
        gamesPlayed: row._count._all,
        totalFp: Math.round((row._sum.fantasyPoints ?? 0) * 10) / 10,
      }))
      .sort((a, b) => b.totalFp - a.totalFp)
      .slice(0, 10);

    const topPlayerRows =
      topAgg.length > 0
        ? await this.prisma.client.playerInstance.findMany({
            where: { id: { in: topAgg.map((t) => t.playerInstanceId) } },
            include: { currentTeam: { select: { code: true } } },
          })
        : [];
    const topPlayerById = new Map(topPlayerRows.map((p) => [p.id, p]));

    const titleMap = new Map<
      string,
      { leagueTeamId: string; teamName: string; teamCode: string; titles: number }
    >();
    for (const s of seasons) {
      if (s.championTeamId && s.championTeamName && s.championTeamCode) {
        const cur = titleMap.get(s.championTeamId);
        if (cur) {
          cur.titles += 1;
        } else {
          titleMap.set(s.championTeamId, {
            leagueTeamId: s.championTeamId,
            teamName: s.championTeamName,
            teamCode: s.championTeamCode,
            titles: 1,
          });
        }
      }
    }

    return {
      seasons,
      awards: awardRows.map((a) => ({
        id: a.id,
        seasonId: a.seasonId,
        seasonNumber: a.season.seasonNumber,
        seasonName: a.season.name,
        awardType: a.awardType,
        playerInstanceId: a.playerInstanceId,
        playerName: a.player.name,
        playerPosition: a.player.position,
        leagueTeamId: a.leagueTeamId,
        teamName: a.team.name,
        teamCode: a.team.code,
        metricValue: a.metricValue,
        summary: a.summary,
        rewardMillions: a.rewardMillions,
      })),
      highestRoundScore: bestRoundScore
        ? {
            seasonName: bestRoundScore.season.name,
            roundNumber: bestRoundScore.roundNumber,
            teamName: bestRoundScore.team.name,
            teamCode: bestRoundScore.team.code,
            totalFp: bestRoundScore.totalFp,
          }
        : null,
      allTimeTopPlayers: topAgg.flatMap((row) => {
        const p = topPlayerById.get(row.playerInstanceId);
        if (!p) return [];
        return [
          {
            playerInstanceId: p.id,
            name: p.name,
            position: p.position,
            teamCode: p.currentTeam.code,
            totalFp: row.totalFp,
            gamesPlayed: row.gamesPlayed,
            avgFp: row.gamesPlayed > 0 ? Math.round((row.totalFp / row.gamesPlayed) * 10) / 10 : 0,
          },
        ];
      }),
      championshipTally: [...titleMap.values()].sort((a, b) => b.titles - a.titles),
    };
  }

  async rollOverSeason(leagueId: string) {
    const res = await advanceSeasonForLeague(this.prisma.client, { leagueId });
    this.realtime.emitLeagueEvent({
      leagueId,
      eventType: SOCKET_EVENTS.seasonRollover,
      timestamp: new Date().toISOString(),
    });
    return res;
  }
}
