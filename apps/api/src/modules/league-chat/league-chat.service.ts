import { Injectable } from '@nestjs/common';
import { type LeagueChatMessageDto, SOCKET_EVENTS } from '@dreamfive/shared';

import { PrismaService } from '../../database/prisma.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

@Injectable()
export class LeagueChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async listMessages(leagueId: string, limit = 80): Promise<readonly LeagueChatMessageDto[]> {
    const safeLimit = Math.max(10, Math.min(200, limit));
    const rows = await this.prisma.client.leagueChatMessage.findMany({
      where: { leagueId },
      include: {
        user: { include: { profile: true } },
        team: { select: { code: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return rows.reverse().map((row) => ({
      id: row.id,
      leagueId: row.leagueId,
      userId: row.userId,
      username: row.user.profile?.username ?? row.user.email,
      userTag: row.user.profile?.tag ?? '#000000',
      userAvatarUrl: row.user.profile?.avatarUrl ?? null,
      leagueTeamId: row.leagueTeamId,
      teamCode: row.team?.code ?? null,
      content: row.content,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async postMessage(params: {
    readonly leagueId: string;
    readonly userId: string;
    readonly leagueTeamId: string;
    readonly content: string;
  }): Promise<LeagueChatMessageDto> {
    const created = await this.prisma.client.leagueChatMessage.create({
      data: {
        leagueId: params.leagueId,
        userId: params.userId,
        leagueTeamId: params.leagueTeamId,
        content: params.content.trim(),
      },
      include: {
        user: { include: { profile: true } },
        team: { select: { code: true } },
      },
    });

    const dto: LeagueChatMessageDto = {
      id: created.id,
      leagueId: created.leagueId,
      userId: created.userId,
      username: created.user.profile?.username ?? created.user.email,
      userTag: created.user.profile?.tag ?? '#000000',
      userAvatarUrl: created.user.profile?.avatarUrl ?? null,
      leagueTeamId: created.leagueTeamId,
      teamCode: created.team?.code ?? null,
      content: created.content,
      createdAt: created.createdAt.toISOString(),
    };

    this.realtime.emitLeagueEvent({
      leagueId: params.leagueId,
      eventType: SOCKET_EVENTS.chatMessage,
      timestamp: dto.createdAt,
    });

    return dto;
  }
}
