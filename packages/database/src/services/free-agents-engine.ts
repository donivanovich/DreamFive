import { generateFreeAgentPoolBlueprints } from '@dreamfive/simulation-engine';
import { parseLeagueRulesConfig, POSITIONS, type Position } from '@dreamfive/shared';

import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import { recordHumanTeamMailsInTx, resolveMailSeasonIdInTx } from './league-mail.js';
import { acquireLeagueAdvisoryLockInTx } from './simulation-runner.js';
import { findActiveTransferBlocks, getTeamCompletedMatchesCount } from './transfer-engine.js';

/**
 * Asegura de forma idempotente que exista una bolsa inicial de 20 agentes libres
 * (4 por posición) en la liga.
 */
export async function ensureFreeAgentPoolSeededInTx(
  tx: Prisma.TransactionClient,
  params: { readonly leagueId: string; readonly simulationSeed: string },
): Promise<number> {
  const existingCount = await tx.freeAgent.count({
    where: { leagueId: params.leagueId },
  });
  if (existingCount > 0) {
    return existingCount;
  }

  const existingPlayers = await tx.playerInstance.findMany({
    where: { leagueId: params.leagueId },
    select: { name: true },
  });

  const blueprints = generateFreeAgentPoolBlueprints({
    seed: `${params.simulationSeed}:free-agents-v1`,
    existingNames: existingPlayers.map((p) => p.name),
    countPerPosition: 4,
  });

  await tx.freeAgent.createMany({
    data: blueprints.map((bp) => ({
      leagueId: params.leagueId,
      name: bp.fullName,
      initials: bp.initials,
      position: bp.position,
      role: bp.initialRole,
      age: bp.age,
      priceMillions: bp.basePriceMillions,
      overallRating: bp.overallRating,
      offense: bp.offense,
      defense: bp.defense,
      playmaking: bp.playmaking,
      rebounding: bp.rebounding,
      athleticism: bp.athleticism,
      iq: bp.iq,
    })),
  });

  return blueprints.length;
}

export interface SignFreeAgentResult {
  readonly signedPlayerId: string;
  readonly signedPlayerName: string;
  readonly droppedPlayerName: string;
  readonly paidMillions: number;
  readonly remainingBudgetMillions: number;
}

/**
 * Ficha atómicamente a un agente libre, cortando a un jugador de la plantilla
 * (que pasa a la bolsa de agentes libres) manteniendo exactamente 18 jugadores
 * y cobertura de las 5 posiciones.
 */
export async function signFreeAgentAtomic(
  prisma: PrismaClient,
  params: {
    readonly leagueId: string;
    readonly leagueTeamId: string;
    readonly freeAgentId: string;
    readonly dropPlayerInstanceId: string;
    readonly bidMillions?: number;
  },
): Promise<SignFreeAgentResult> {
  return prisma.$transaction(async (tx) => {
    await acquireLeagueAdvisoryLockInTx(tx, params.leagueId);

    const [league, team, freeAgent, roster] = await Promise.all([
      tx.league.findUnique({ where: { id: params.leagueId } }),
      tx.leagueTeam.findFirst({
        where: { id: params.leagueTeamId, leagueId: params.leagueId },
      }),
      tx.freeAgent.findFirst({
        where: { id: params.freeAgentId, leagueId: params.leagueId, isSigned: false },
      }),
      tx.playerInstance.findMany({
        where: {
          leagueId: params.leagueId,
          currentTeamId: params.leagueTeamId,
          isRetired: false,
        },
      }),
    ]);

    if (!league || !team) {
      throw new Error('Liga o franquicia no encontrada.');
    }

    const rules = parseLeagueRulesConfig(league.rulesConfigJson);
    if (!rules.waiversEnabled) {
      throw new Error('La agencia libre y waivers están deshabilitados en esta liga.');
    }

    if (!freeAgent) {
      throw new Error('El agente libre ya no está disponible.');
    }

    const dropPlayer = roster.find((p) => p.id === params.dropPlayerInstanceId);
    if (!dropPlayer) {
      throw new Error('El jugador a liberar no pertenece a tu plantilla activa.');
    }

    const activeBlocks = await findActiveTransferBlocks(tx, {
      leagueId: params.leagueId,
      proposingTeamId: params.leagueTeamId,
      candidatePlayerIds: [dropPlayer.id],
    });
    if (activeBlocks.length > 0) {
      throw new Error(
        `${dropPlayer.name} tiene un bloqueo activo de traspaso y no puede ser liberado todavía.`,
      );
    }

    const fee =
      Math.round(
        Math.max(freeAgent.priceMillions, params.bidMillions ?? freeAgent.priceMillions) * 10,
      ) / 10;
    if (team.budgetMillions + 1e-6 < fee) {
      throw new Error(
        `Presupuesto insuficiente ($${team.budgetMillions.toFixed(1)}M disponibles, necesarios $${fee.toFixed(1)}M).`,
      );
    }

    // Validar cobertura de las 5 posiciones tras el cambio (18 -> 18)
    const nextPositions = new Set<Position>();
    for (const p of roster) {
      if (p.id !== dropPlayer.id) {
        nextPositions.add(p.position);
      }
    }
    nextPositions.add(freeAgent.position);
    const missingPositions = POSITIONS.filter((pos) => !nextPositions.has(pos));
    if (missingPositions.length > 0) {
      throw new Error(
        `Operación inválida: tu plantilla perdería cobertura en ${missingPositions.join(', ')}.`,
      );
    }

    const teamMatches = await getTeamCompletedMatchesCount(
      tx,
      params.leagueId,
      params.leagueTeamId,
    );
    const lockMatches = rules.tradeAcquiredLockMatches;

    // 1) Crear nueva instancia del agente libre fichado
    const signedPlayer = await tx.playerInstance.create({
      data: {
        leagueId: params.leagueId,
        currentTeamId: params.leagueTeamId,
        name: freeAgent.name,
        initials: freeAgent.initials,
        position: freeAgent.position,
        role: freeAgent.role,
        age: freeAgent.age,
        priceMillions: freeAgent.priceMillions,
        seasonStartPriceMillions: freeAgent.priceMillions,
        seasonStartOverall: freeAgent.overallRating,
        overallRating: freeAgent.overallRating,
        offense: freeAgent.offense,
        defense: freeAgent.defense,
        playmaking: freeAgent.playmaking,
        rebounding: freeAgent.rebounding,
        athleticism: freeAgent.athleticism,
        iq: freeAgent.iq,
        status: 'HEALTHY',
        tradeLockTeamId: lockMatches > 0 ? params.leagueTeamId : null,
        tradeLockUntilTeamMatches: lockMatches > 0 ? teamMatches + lockMatches : null,
      },
    });

    // 2) Actualizar RosterSlot y liberar al jugador cortado hacia FreeAgent pool
    await tx.rosterSlot.deleteMany({
      where: { leagueId: params.leagueId, playerInstanceId: dropPlayer.id },
    });
    await tx.rosterSlot.create({
      data: {
        leagueId: params.leagueId,
        leagueTeamId: params.leagueTeamId,
        playerInstanceId: signedPlayer.id,
      },
    });

    await tx.playerInstance.update({
      where: { id: dropPlayer.id },
      data: {
        isRetired: true,
        trainingFocus: null,
        trainingAssignedAt: null,
      },
    });

    // Reemplazar en alineaciones abiertas si el jugador cortado era titular o suplente
    const openLineups = await tx.lineup.findMany({
      where: { leagueId: params.leagueId, leagueTeamId: params.leagueTeamId, isLocked: false },
    });
    const replacementByPos =
      dropPlayer.position === signedPlayer.position
        ? signedPlayer.id
        : (roster.find((p) => p.id !== dropPlayer.id && p.position === dropPlayer.position)?.id ??
          null);
    for (const lineup of openLineups) {
      const updates: Record<string, string | null> = {};
      if (lineup.pgPlayerId === dropPlayer.id) updates['pgPlayerId'] = replacementByPos;
      if (lineup.sgPlayerId === dropPlayer.id) updates['sgPlayerId'] = replacementByPos;
      if (lineup.sfPlayerId === dropPlayer.id) updates['sfPlayerId'] = replacementByPos;
      if (lineup.pfPlayerId === dropPlayer.id) updates['pfPlayerId'] = replacementByPos;
      if (lineup.cPlayerId === dropPlayer.id) updates['cPlayerId'] = replacementByPos;
      if (lineup.backupPgPlayerId === dropPlayer.id) updates['backupPgPlayerId'] = null;
      if (lineup.backupSgPlayerId === dropPlayer.id) updates['backupSgPlayerId'] = null;
      if (lineup.backupSfPlayerId === dropPlayer.id) updates['backupSfPlayerId'] = null;
      if (lineup.backupPfPlayerId === dropPlayer.id) updates['backupPfPlayerId'] = null;
      if (lineup.backupCPlayerId === dropPlayer.id) updates['backupCPlayerId'] = null;
      if (Object.keys(updates).length > 0) {
        await tx.lineup.update({ where: { id: lineup.id }, data: updates });
      }
    }

    // Enviar al jugador cortado al pool de agentes libres
    await tx.freeAgent.create({
      data: {
        leagueId: params.leagueId,
        name: dropPlayer.name,
        initials: dropPlayer.initials,
        position: dropPlayer.position,
        role: dropPlayer.role,
        age: dropPlayer.age,
        priceMillions: dropPlayer.priceMillions,
        overallRating: dropPlayer.overallRating,
        offense: dropPlayer.offense,
        defense: dropPlayer.defense,
        playmaking: dropPlayer.playmaking,
        rebounding: dropPlayer.rebounding,
        athleticism: dropPlayer.athleticism,
        iq: dropPlayer.iq,
        sourcePlayerInstanceId: dropPlayer.id,
      },
    });

    // 3) Marcar agente libre fichado, registrar WaiverClaim y descontar presupuesto
    const now = new Date();
    await tx.freeAgent.update({
      where: { id: freeAgent.id },
      data: {
        isSigned: true,
        signedByTeamId: params.leagueTeamId,
        signedAt: now,
      },
    });

    await tx.waiverClaim.create({
      data: {
        leagueId: params.leagueId,
        leagueTeamId: params.leagueTeamId,
        freeAgentId: freeAgent.id,
        dropPlayerInstanceId: dropPlayer.id,
        bidMillions: fee,
        status: 'AWARDED',
        resolvedAt: now,
      },
    });

    const nextBudget = Math.max(0, Math.round((team.budgetMillions - fee) * 10) / 10);
    await tx.leagueTeam.update({
      where: { id: team.id },
      data: { budgetMillions: nextBudget },
    });

    const seasonId = await resolveMailSeasonIdInTx(tx, params.leagueId);
    if (seasonId) {
      await recordHumanTeamMailsInTx(tx, [
        {
          leagueId: params.leagueId,
          seasonId,
          leagueTeamId: team.id,
          roundNumber: null,
          category: 'WAIVER_SIGNED',
          subject: `Free Agent Signed: ${signedPlayer.name}`,
          body: `${team.name} signed ${signedPlayer.name} (${signedPlayer.position}) for $${fee.toFixed(1)}M and waived ${dropPlayer.name} (${dropPlayer.position}) to the free-agent pool.`,
          metadata: {
            signedPlayerId: signedPlayer.id,
            droppedPlayerId: dropPlayer.id,
            feeMillions: fee,
          },
        },
      ]);
    }

    return {
      signedPlayerId: signedPlayer.id,
      signedPlayerName: signedPlayer.name,
      droppedPlayerName: dropPlayer.name,
      paidMillions: fee,
      remainingBudgetMillions: nextBudget,
    };
  });
}
