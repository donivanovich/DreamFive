import type { PrismaClient } from '../generated/prisma/client.js';
import {
  buildPresidentPromotionMailInput,
  recordHumanTeamMailsInTx,
  resolveMailSeasonIdInTx,
} from './league-mail.js';

export interface LeaveLeagueResult {
  readonly leagueId: string;
  readonly leagueCompleted: boolean;
  readonly newPresidentUserId: string | null;
}

/**
 * Permite a un miembro abandonar una liga sin borrar su cuenta:
 * - Devuelve su equipo al control de la CPU conservando historial y estadísticas.
 * - Si era presidente y quedan otros mánagers humanos, exige (o asigna) sucesor.
 * - Si era el último miembro humano, marca la liga como COMPLETED.
 */
export async function leaveLeagueWithHandover(
  prisma: PrismaClient,
  params: {
    readonly leagueId: string;
    readonly userId: string;
    readonly successorUserId?: string;
  },
): Promise<LeaveLeagueResult> {
  return prisma.$transaction(async (tx) => {
    const [league, membership] = await Promise.all([
      tx.league.findUnique({ where: { id: params.leagueId } }),
      tx.leagueMember.findUnique({
        where: { leagueId_userId: { leagueId: params.leagueId, userId: params.userId } },
        include: { user: { include: { profile: true } } },
      }),
    ]);

    if (!league || !membership) {
      throw new Error('No perteneces a esta liga.');
    }

    const otherMembers = await tx.leagueMember.findMany({
      where: { leagueId: params.leagueId, userId: { not: params.userId } },
      include: { user: { include: { profile: true } }, team: { select: { name: true } } },
      orderBy: { joinedAt: 'asc' },
    });

    let newPresidentUserId: string | null = null;
    let leagueCompleted = false;

    if (membership.role === 'PRESIDENT') {
      if (otherMembers.length === 0) {
        leagueCompleted = true;
      } else {
        const chosenSuccessor = params.successorUserId
          ? otherMembers.find((m) => m.userId === params.successorUserId)
          : undefined;
        if (!chosenSuccessor) {
          throw new Error(
            'Como presidente debes elegir un sucesor entre los miembros activos antes de abandonar la liga.',
          );
        }

        const existingPresidency = await tx.league.findFirst({
          where: {
            presidentUserId: chosenSuccessor.userId,
            status: 'ACTIVE',
            id: { not: params.leagueId },
          },
          select: { id: true },
        });
        if (existingPresidency) {
          throw new Error('El sucesor elegido ya preside otra liga activa.');
        }

        await tx.leagueMember.update({
          where: { id: chosenSuccessor.id },
          data: { role: 'PRESIDENT' },
        });
        await tx.league.update({
          where: { id: params.leagueId },
          data: { presidentUserId: chosenSuccessor.userId },
        });
        newPresidentUserId = chosenSuccessor.userId;

        const seasonId = await resolveMailSeasonIdInTx(tx, params.leagueId);
        if (seasonId) {
          await recordHumanTeamMailsInTx(tx, [
            buildPresidentPromotionMailInput({
              leagueId: params.leagueId,
              seasonId,
              leagueTeamId: chosenSuccessor.leagueTeamId,
              leagueName: league.name,
              previousPresidentName: membership.user.profile?.username ?? membership.user.email,
              newPresidentName:
                chosenSuccessor.user.profile?.username ?? chosenSuccessor.user.email,
              teamName: chosenSuccessor.team.name,
            }),
          ]);
        }
      }
    }

    await tx.leagueTeam.update({
      where: { id: membership.leagueTeamId },
      data: { isCpuControlled: true },
    });
    await tx.leagueMember.delete({
      where: { id: membership.id },
    });

    if (leagueCompleted) {
      await tx.league.update({
        where: { id: params.leagueId },
        data: { status: 'COMPLETED' },
      });
    }

    return {
      leagueId: params.leagueId,
      leagueCompleted,
      newPresidentUserId,
    };
  });
}

/**
 * Permite al presidente expulsar a otro miembro humano de la liga devolviendo
 * su equipo al control de la CPU.
 */
export async function kickLeagueMember(
  prisma: PrismaClient,
  params: {
    readonly leagueId: string;
    readonly presidentUserId: string;
    readonly targetUserId: string;
  },
): Promise<{ readonly kickedUserId: string; readonly teamId: string }> {
  if (params.presidentUserId === params.targetUserId) {
    throw new Error('Usa la opción de abandonar liga para salir tú mismo.');
  }

  return prisma.$transaction(async (tx) => {
    const [president, target] = await Promise.all([
      tx.leagueMember.findUnique({
        where: { leagueId_userId: { leagueId: params.leagueId, userId: params.presidentUserId } },
      }),
      tx.leagueMember.findUnique({
        where: { leagueId_userId: { leagueId: params.leagueId, userId: params.targetUserId } },
      }),
    ]);

    if (president?.role !== 'PRESIDENT') {
      throw new Error('Solo el presidente puede expulsar miembros de la liga.');
    }
    if (!target) {
      throw new Error('El miembro indicado no pertenece a esta liga.');
    }

    await tx.leagueTeam.update({
      where: { id: target.leagueTeamId },
      data: { isCpuControlled: true },
    });
    await tx.leagueMember.delete({ where: { id: target.id } });

    return {
      kickedUserId: target.userId,
      teamId: target.leagueTeamId,
    };
  });
}

/**
 * Permite al presidente transferir manualmente la presidencia a otro miembro humano.
 */
export async function transferLeaguePresidency(
  prisma: PrismaClient,
  params: {
    readonly leagueId: string;
    readonly currentPresidentUserId: string;
    readonly newPresidentUserId: string;
  },
): Promise<{ readonly newPresidentUserId: string }> {
  if (params.currentPresidentUserId === params.newPresidentUserId) {
    throw new Error('Ya eres el presidente de esta liga.');
  }

  return prisma.$transaction(async (tx) => {
    const [league, currentPres, nextPres] = await Promise.all([
      tx.league.findUnique({ where: { id: params.leagueId } }),
      tx.leagueMember.findUnique({
        where: {
          leagueId_userId: { leagueId: params.leagueId, userId: params.currentPresidentUserId },
        },
        include: { user: { include: { profile: true } } },
      }),
      tx.leagueMember.findUnique({
        where: {
          leagueId_userId: { leagueId: params.leagueId, userId: params.newPresidentUserId },
        },
        include: { user: { include: { profile: true } }, team: { select: { name: true } } },
      }),
    ]);

    if (!league || currentPres?.role !== 'PRESIDENT') {
      throw new Error('Solo el presidente actual puede transferir la presidencia.');
    }
    if (!nextPres) {
      throw new Error('El nuevo presidente debe ser miembro activo de esta liga.');
    }

    const otherPresidency = await tx.league.findFirst({
      where: {
        presidentUserId: nextPres.userId,
        status: 'ACTIVE',
        id: { not: params.leagueId },
      },
      select: { id: true },
    });
    if (otherPresidency) {
      throw new Error('Ese mánager ya preside otra liga activa.');
    }

    await tx.leagueMember.update({ where: { id: currentPres.id }, data: { role: 'MEMBER' } });
    await tx.leagueMember.update({ where: { id: nextPres.id }, data: { role: 'PRESIDENT' } });
    await tx.league.update({
      where: { id: params.leagueId },
      data: { presidentUserId: nextPres.userId },
    });

    const seasonId = await resolveMailSeasonIdInTx(tx, params.leagueId);
    if (seasonId) {
      await recordHumanTeamMailsInTx(tx, [
        buildPresidentPromotionMailInput({
          leagueId: params.leagueId,
          seasonId,
          leagueTeamId: nextPres.leagueTeamId,
          leagueName: league.name,
          previousPresidentName: currentPres.user.profile?.username ?? currentPres.user.email,
          newPresidentName: nextPres.user.profile?.username ?? nextPres.user.email,
          teamName: nextPres.team.name,
        }),
      ]);
    }

    return { newPresidentUserId: nextPres.userId };
  });
}
