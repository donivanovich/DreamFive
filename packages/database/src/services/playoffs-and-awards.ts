import { buildQuarterfinalPlayoffFixtures, createSeededRng } from '@dreamfive/simulation-engine';
import { parseLeagueRulesConfig } from '@dreamfive/shared';

import type { Prisma, SeasonAwardType } from '../generated/prisma/client.js';
import { type CreateLeagueMailInput, recordHumanTeamMailsInTx } from './league-mail.js';

const MAJOR_AWARD_BONUS_MILLIONS = 0.5;
const CHAMPION_BONUS_MILLIONS = 2.0;

export interface PlayoffProgressionResult {
  readonly seasonCompleted: boolean;
  readonly playoffsProgressed: boolean;
  readonly championTeamId: string | null;
}

function resolveMatchWinnerTeamId(match: {
  readonly homeTeamId: string;
  readonly awayTeamId: string;
  readonly homeScore: number | null;
  readonly awayScore: number | null;
}): string {
  return (match.homeScore ?? 0) >= (match.awayScore ?? 0) ? match.homeTeamId : match.awayTeamId;
}

/**
 * Avanza el cuadro de Playoffs (Cuartos -> Semifinales -> Final -> Campeón)
 * cuando concluyen todos los partidos programados de la ronda actual.
 */
export async function ensurePlayoffBracketProgressedInTx(
  tx: Prisma.TransactionClient,
  params: {
    readonly leagueId: string;
    readonly seasonId: string;
    readonly seasonNumber: number;
    readonly seasonName: string;
    readonly totalRounds: number;
    readonly latestClockAt?: Date;
  },
): Promise<PlayoffProgressionResult> {
  const { leagueId, seasonId, seasonNumber, seasonName, totalRounds } = params;
  const [league, season] = await Promise.all([
    tx.league.findUnique({
      where: { id: leagueId },
      select: { rulesConfigJson: true, gameClockAt: true },
    }),
    tx.season.findUnique({ where: { id: seasonId } }),
  ]);

  if (!league || !season) {
    return { seasonCompleted: true, playoffsProgressed: false, championTeamId: null };
  }

  const rules = parseLeagueRulesConfig(league.rulesConfigJson);
  const standings = await tx.standing.findMany({
    where: { leagueId, seasonId },
    include: { team: { select: { id: true, name: true, code: true } } },
    orderBy: [{ rank: 'asc' }, { fantasyPoints: 'desc' }],
  });

  if (!rules.playoffsEnabled || standings.length < 8) {
    const champion = standings[0]?.team ?? null;
    await tx.season.update({
      where: { id: seasonId },
      data: {
        phase: 'COMPLETED',
        championTeamId: champion?.id ?? null,
      },
    });
    await computeAndPersistSeasonAwardsInTx(tx, {
      leagueId,
      seasonId,
      seasonNumber,
      seasonName,
    });
    return {
      seasonCompleted: true,
      playoffsProgressed: false,
      championTeamId: champion?.id ?? null,
    };
  }

  const baseClockMs = (params.latestClockAt ?? league.gameClockAt).getTime();

  // 1) Fin de liga regular -> sembrar Cuartos de Final (Top 8)
  if (season.phase === 'REGULAR') {
    const existingQf = await tx.match.count({
      where: { leagueId, seasonId, stage: 'PLAYOFF_QF' },
    });
    if (existingQf === 0) {
      const top8Ids = standings.slice(0, 8).map((s) => s.leagueTeamId);
      const qfFixtures = buildQuarterfinalPlayoffFixtures({
        seededTeamIds: top8Ids,
        baseRoundNumber: totalRounds,
        startAfterMs: baseClockMs,
      });

      await tx.match.createMany({
        data: qfFixtures.map((f) => ({
          leagueId,
          seasonId,
          roundNumber: f.roundNumber,
          stage: 'PLAYOFF_QF',
          bracketSlot: f.bracketSlot,
          scheduledAt: new Date(f.scheduledAtIso),
          status: 'SCHEDULED',
          homeTeamId: f.homeTeamId,
          awayTeamId: f.awayTeamId,
          seed: `${leagueId}:s${String(seasonNumber)}:po:qf:${String(f.bracketSlot)}`,
        })),
      });

      await tx.season.update({
        where: { id: seasonId },
        data: { phase: 'PLAYOFFS' },
      });

      const humanTeams = await tx.leagueTeam.findMany({
        where: { leagueId, isCpuControlled: false },
        select: { id: true },
      });
      const top8Codes = standings
        .slice(0, 8)
        .map((s, idx) => `#${String(idx + 1)} ${s.team.code}`)
        .join(', ');
      await recordHumanTeamMailsInTx(
        tx,
        humanTeams.map((t): CreateLeagueMailInput => ({
          leagueId,
          seasonId,
          leagueTeamId: t.id,
          roundNumber: totalRounds + 1,
          category: 'PLAYOFF_UPDATE',
          subject: `Playoffs Quarterfinals Set (${seasonName})`,
          body: `Regular season complete! Top 8 qualified for the Playoffs: ${top8Codes}. Quarterfinal matchups are scheduled.`,
          metadata: { stage: 'PLAYOFF_QF', qualifiers: top8Ids },
        })),
      );

      return { seasonCompleted: false, playoffsProgressed: true, championTeamId: null };
    }
  }

  // 2) Cuartos finalizados -> sembrar Semifinales
  const qfMatches = await tx.match.findMany({
    where: { leagueId, seasonId, stage: 'PLAYOFF_QF' },
    orderBy: { bracketSlot: 'asc' },
  });
  const sfMatches = await tx.match.findMany({
    where: { leagueId, seasonId, stage: 'PLAYOFF_SF' },
    orderBy: { bracketSlot: 'asc' },
  });

  if (
    qfMatches.length === 4 &&
    qfMatches.every((m) => m.status === 'FINAL') &&
    sfMatches.length === 0
  ) {
    const winners = qfMatches.map(resolveMatchWinnerTeamId);
    const sfPairs: readonly [string, string][] = [
      [winners[0] ?? '', winners[1] ?? ''],
      [winners[2] ?? '', winners[3] ?? ''],
    ];

    await tx.match.createMany({
      data: sfPairs
        .filter(([h, a]) => h.length > 0 && a.length > 0)
        .map(([homeTeamId, awayTeamId], idx) => ({
          leagueId,
          seasonId,
          roundNumber: totalRounds + 2,
          stage: 'PLAYOFF_SF',
          bracketSlot: idx + 1,
          scheduledAt: new Date(baseClockMs + (idx + 1) * 45 * 60_000),
          status: 'SCHEDULED',
          homeTeamId,
          awayTeamId,
          seed: `${leagueId}:s${String(seasonNumber)}:po:sf:${String(idx + 1)}`,
        })),
    });

    const humanTeams = await tx.leagueTeam.findMany({
      where: { leagueId, isCpuControlled: false },
      select: { id: true },
    });
    await recordHumanTeamMailsInTx(
      tx,
      humanTeams.map((t): CreateLeagueMailInput => ({
        leagueId,
        seasonId,
        leagueTeamId: t.id,
        roundNumber: totalRounds + 2,
        category: 'PLAYOFF_UPDATE',
        subject: `Playoffs Semifinals Set (${seasonName})`,
        body: 'Quarterfinals finished! The 4 remaining franchises advance to the Semifinals.',
        metadata: { stage: 'PLAYOFF_SF' },
      })),
    );

    return { seasonCompleted: false, playoffsProgressed: true, championTeamId: null };
  }

  // 3) Semifinales finalizadas -> sembrar Final
  const finalMatches = await tx.match.findMany({
    where: { leagueId, seasonId, stage: 'PLAYOFF_FINAL' },
    orderBy: { bracketSlot: 'asc' },
  });

  if (
    sfMatches.length === 2 &&
    sfMatches.every((m) => m.status === 'FINAL') &&
    finalMatches.length === 0
  ) {
    const sfWinners = sfMatches.map(resolveMatchWinnerTeamId);
    const homeTeamId = sfWinners[0];
    const awayTeamId = sfWinners[1];
    if (homeTeamId && awayTeamId) {
      await tx.match.create({
        data: {
          leagueId,
          seasonId,
          roundNumber: totalRounds + 3,
          stage: 'PLAYOFF_FINAL',
          bracketSlot: 1,
          scheduledAt: new Date(baseClockMs + 60 * 60_000),
          status: 'SCHEDULED',
          homeTeamId,
          awayTeamId,
          seed: `${leagueId}:s${String(seasonNumber)}:po:final:1`,
        },
      });

      const humanTeams = await tx.leagueTeam.findMany({
        where: { leagueId, isCpuControlled: false },
        select: { id: true },
      });
      await recordHumanTeamMailsInTx(
        tx,
        humanTeams.map((t): CreateLeagueMailInput => ({
          leagueId,
          seasonId,
          leagueTeamId: t.id,
          roundNumber: totalRounds + 3,
          category: 'PLAYOFF_UPDATE',
          subject: `Championship Final Set (${seasonName})`,
          body: 'The DreamFive Championship Final is set! Winner takes the ring and a $2.0M championship bonus.',
          metadata: { stage: 'PLAYOFF_FINAL' },
        })),
      );

      return { seasonCompleted: false, playoffsProgressed: true, championTeamId: null };
    }
  }

  // 4) Final completada -> coronar campeón y calcular premios de temporada
  const championshipFinal = finalMatches[0];
  if (championshipFinal?.status === 'FINAL') {
    const championTeamId = resolveMatchWinnerTeamId(championshipFinal);
    const championTeam = await tx.leagueTeam.findUnique({
      where: { id: championTeamId },
      select: { id: true, name: true, code: true },
    });

    await tx.season.update({
      where: { id: seasonId },
      data: {
        phase: 'COMPLETED',
        championTeamId,
      },
    });

    if (championTeam) {
      await tx.leagueTeam.update({
        where: { id: championTeam.id },
        data: { budgetMillions: { increment: CHAMPION_BONUS_MILLIONS } },
      });
    }

    await computeAndPersistSeasonAwardsInTx(tx, {
      leagueId,
      seasonId,
      seasonNumber,
      seasonName,
    });

    const humanTeams = await tx.leagueTeam.findMany({
      where: { leagueId, isCpuControlled: false },
      select: { id: true },
    });
    if (championTeam) {
      await recordHumanTeamMailsInTx(
        tx,
        humanTeams.map((t): CreateLeagueMailInput => ({
          leagueId,
          seasonId,
          leagueTeamId: t.id,
          roundNumber: totalRounds + 3,
          category: 'PLAYOFF_UPDATE',
          subject: `Champion Crowned: ${championTeam.name} (${seasonName})`,
          body: `${championTeam.name} (${championTeam.code}) won the ${seasonName} Championship Final and earned a $${CHAMPION_BONUS_MILLIONS.toFixed(1)}M bonus!`,
          metadata: { stage: 'PLAYOFF_FINAL', championTeamId: championTeam.id },
        })),
      );
    }

    return { seasonCompleted: true, playoffsProgressed: true, championTeamId };
  }

  return { seasonCompleted: false, playoffsProgressed: false, championTeamId: null };
}

/**
 * Calcula y persiste los premios oficiales de temporada (MVP, DPOY, MIP, ROY y
 * Quinteto Ideal ALL_LEAGUE_PG..C) de forma determinista e idempotente.
 */
export async function computeAndPersistSeasonAwardsInTx(
  tx: Prisma.TransactionClient,
  params: {
    readonly leagueId: string;
    readonly seasonId: string;
    readonly seasonNumber: number;
    readonly seasonName: string;
  },
): Promise<number> {
  const { leagueId, seasonId, seasonNumber, seasonName } = params;

  const existingAwardsCount = await tx.seasonAward.count({
    where: { leagueId, seasonId },
  });
  if (existingAwardsCount > 0) {
    return existingAwardsCount;
  }

  const [players, aggregatedStats] = await Promise.all([
    tx.playerInstance.findMany({
      where: { leagueId, isRetired: false },
      include: { currentTeam: { select: { id: true, name: true, code: true } } },
    }),
    tx.playerMatchStat.groupBy({
      by: ['playerInstanceId'],
      where: { leagueId, seasonId, minutes: { gt: 0 } },
      _count: { _all: true },
      _sum: {
        fantasyPoints: true,
        pts: true,
        reb: true,
        ast: true,
        stl: true,
        blk: true,
      },
    }),
  ]);

  if (players.length === 0 || aggregatedStats.length === 0) {
    return 0;
  }

  const playerById = new Map(players.map((p) => [p.id, p]));
  const rng = createSeededRng(`${leagueId}:awards:s${String(seasonNumber)}`);

  const candidates = aggregatedStats.flatMap((row) => {
    const player = playerById.get(row.playerInstanceId);
    if (!player) {
      return [];
    }
    const games = row._count._all;
    const totalFp = Math.round((row._sum.fantasyPoints ?? 0) * 10) / 10;
    const stlTotal = row._sum.stl ?? 0;
    const blkTotal = row._sum.blk ?? 0;
    const defScore =
      Math.round((stlTotal * 1.4 + blkTotal * 1.6 + player.defense * 0.25) * 10) / 10;
    const startPrice = player.seasonStartPriceMillions ?? player.priceMillions;
    const priceGrowth = Math.round((player.priceMillions - startPrice) * 10) / 10;
    const startOvr = player.seasonStartOverall ?? player.overallRating;
    const mipScore =
      Math.round(((player.overallRating - startOvr) * 4 + priceGrowth + totalFp * 0.01) * 10) / 10;
    return [
      {
        player,
        games,
        totalFp,
        stlTotal,
        blkTotal,
        defScore,
        mipScore,
        tieBreak: rng.nextFloat() * 0.001,
      },
    ];
  });

  if (candidates.length === 0) {
    return 0;
  }

  const maxGames = Math.max(...candidates.map((c) => c.games));
  const minGamesMajor = Math.max(1, Math.floor(maxGames * 0.5));
  const eligibleMajor = candidates.filter((c) => c.games >= minGamesMajor);
  const poolMajor = eligibleMajor.length > 0 ? eligibleMajor : candidates;

  const pickBest = (list: typeof candidates, scoreFn: (c: (typeof candidates)[number]) => number) =>
    [...list].sort((a, b) => scoreFn(b) + b.tieBreak - (scoreFn(a) + a.tieBreak))[0];

  const awardsToCreate: {
    readonly awardType: SeasonAwardType;
    readonly candidate: (typeof candidates)[number];
    readonly metricValue: number;
    readonly summary: string;
    readonly rewardMillions: number;
  }[] = [];

  const mvp = pickBest(poolMajor, (c) => c.totalFp);
  if (mvp) {
    awardsToCreate.push({
      awardType: 'MVP',
      candidate: mvp,
      metricValue: mvp.totalFp,
      summary: `${mvp.player.name} (${mvp.player.currentTeam.code}) — ${String(mvp.totalFp)} DP in ${String(mvp.games)}G`,
      rewardMillions: MAJOR_AWARD_BONUS_MILLIONS,
    });
  }

  const dpoy = pickBest(poolMajor, (c) => c.defScore);
  if (dpoy) {
    awardsToCreate.push({
      awardType: 'DPOY',
      candidate: dpoy,
      metricValue: dpoy.defScore,
      summary: `${dpoy.player.name} (${dpoy.player.currentTeam.code}) — ${String(dpoy.stlTotal)} STL, ${String(dpoy.blkTotal)} BLK`,
      rewardMillions: MAJOR_AWARD_BONUS_MILLIONS,
    });
  }

  const mip = pickBest(poolMajor, (c) => c.mipScore);
  if (mip) {
    awardsToCreate.push({
      awardType: 'MIP',
      candidate: mip,
      metricValue: mip.mipScore,
      summary: `${mip.player.name} (${mip.player.currentTeam.code}) — OVR ${String(mip.player.overallRating)}, $${mip.player.priceMillions.toFixed(1)}M`,
      rewardMillions: MAJOR_AWARD_BONUS_MILLIONS,
    });
  }

  const rookies = poolMajor.filter((c) => c.player.role === 'ROOKIE' || c.player.age <= 21);
  const roy = pickBest(rookies.length > 0 ? rookies : poolMajor, (c) => c.totalFp);
  if (roy) {
    awardsToCreate.push({
      awardType: 'ROY',
      candidate: roy,
      metricValue: roy.totalFp,
      summary: `${roy.player.name} (${roy.player.currentTeam.code}) — ${String(roy.totalFp)} DP (${String(roy.player.age)}y)`,
      rewardMillions: MAJOR_AWARD_BONUS_MILLIONS,
    });
  }

  const posAwardPairs: readonly [SeasonAwardType, 'PG' | 'SG' | 'SF' | 'PF' | 'C'][] = [
    ['ALL_LEAGUE_PG', 'PG'],
    ['ALL_LEAGUE_SG', 'SG'],
    ['ALL_LEAGUE_SF', 'SF'],
    ['ALL_LEAGUE_PF', 'PF'],
    ['ALL_LEAGUE_C', 'C'],
  ];
  for (const [awardType, pos] of posAwardPairs) {
    const posPool = poolMajor.filter((c) => c.player.position === pos);
    const best = pickBest(
      posPool.length > 0 ? posPool : candidates.filter((c) => c.player.position === pos),
      (c) => c.totalFp,
    );
    if (best) {
      awardsToCreate.push({
        awardType,
        candidate: best,
        metricValue: best.totalFp,
        summary: `${best.player.name} (${best.player.currentTeam.code}) — ${String(best.totalFp)} DP`,
        rewardMillions: 0,
      });
    }
  }

  if (awardsToCreate.length === 0) {
    return 0;
  }

  await tx.seasonAward.createMany({
    data: awardsToCreate.map((a) => ({
      leagueId,
      seasonId,
      awardType: a.awardType,
      playerInstanceId: a.candidate.player.id,
      leagueTeamId: a.candidate.player.currentTeamId,
      metricValue: a.metricValue,
      summary: a.summary,
      rewardMillions: a.rewardMillions,
    })),
    skipDuplicates: true,
  });

  // Bonificación económica a equipos con premios mayores
  const bonusByTeam = new Map<string, number>();
  for (const a of awardsToCreate) {
    if (a.rewardMillions > 0) {
      bonusByTeam.set(
        a.candidate.player.currentTeamId,
        (bonusByTeam.get(a.candidate.player.currentTeamId) ?? 0) + a.rewardMillions,
      );
    }
  }
  for (const [teamId, bonus] of bonusByTeam.entries()) {
    await tx.leagueTeam.update({
      where: { id: teamId },
      data: { budgetMillions: { increment: Math.round(bonus * 10) / 10 } },
    });
  }

  const humanTeams = await tx.leagueTeam.findMany({
    where: { leagueId, isCpuControlled: false },
    select: { id: true },
  });
  const majorSummary = awardsToCreate
    .filter((a) => a.rewardMillions > 0)
    .map((a) => `${a.awardType}: ${a.summary}`)
    .join(' | ');
  await recordHumanTeamMailsInTx(
    tx,
    humanTeams.map((t): CreateLeagueMailInput => ({
      leagueId,
      seasonId,
      leagueTeamId: t.id,
      roundNumber: null,
      category: 'SEASON_AWARDS',
      subject: `Season Awards Announced (${seasonName})`,
      body: `Official ${seasonName} awards: ${majorSummary}. Major award winners earned a $${MAJOR_AWARD_BONUS_MILLIONS.toFixed(1)}M bonus for their franchise.`,
      metadata: { seasonId, seasonNumber },
    })),
  );

  return awardsToCreate.length;
}
