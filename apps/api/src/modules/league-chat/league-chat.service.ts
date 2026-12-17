import { Injectable } from '@nestjs/common';
import {
  LEAGUE_CHAT_TRADE_OFFER_PREFIX,
  LEAGUE_CHAT_TRADE_OFFER_SUFFIX,
  type LeagueChatMessageDto,
  type LeagueChatTradeOfferDto,
  SOCKET_EVENTS,
  type TransferPlayerSummaryDto,
} from '@dreamfive/shared';

import { PrismaService } from '../../database/prisma.service.js';
import { RealtimeService } from '../../realtime/realtime.service.js';

function extractTradeOfferId(content: string): string | null {
  if (
    !content.startsWith(LEAGUE_CHAT_TRADE_OFFER_PREFIX) ||
    !content.endsWith(LEAGUE_CHAT_TRADE_OFFER_SUFFIX)
  ) {
    return null;
  }
  const inner = content
    .slice(LEAGUE_CHAT_TRADE_OFFER_PREFIX.length, -LEAGUE_CHAT_TRADE_OFFER_SUFFIX.length)
    .trim();
  return inner.length > 0 ? inner : null;
}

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

    const offerIds = rows
      .map((r) => extractTradeOfferId(r.content))
      .filter((id): id is string => id !== null);

    const tradeOfferById = new Map<string, LeagueChatTradeOfferDto>();
    if (offerIds.length > 0) {
      const offers = await this.prisma.client.transferOffer.findMany({
        where: { leagueId, id: { in: offerIds } },
        include: {
          proposingTeam: { select: { id: true, name: true, code: true, isCpuControlled: true } },
          receivingTeam: { select: { id: true, name: true, code: true, isCpuControlled: true } },
        },
      });

      const humanOffers = offers.filter(
        (o) => !o.proposingTeam.isCpuControlled && !o.receivingTeam.isCpuControlled,
      );

      const playerIds = new Set<string>();
      for (const o of humanOffers) {
        for (const id of o.offeredPlayerIds) playerIds.add(id);
        for (const id of o.requestedPlayerIds) playerIds.add(id);
      }

      const players =
        playerIds.size > 0
          ? await this.prisma.client.playerInstance.findMany({
              where: { leagueId, id: { in: [...playerIds] } },
              select: { id: true, name: true, position: true, role: true, priceMillions: true },
            })
          : [];
      const playerMap = new Map<string, TransferPlayerSummaryDto>(
        players.map((p) => [
          p.id,
          {
            id: p.id,
            name: p.name,
            position: p.position,
            role: p.role,
            priceMillions: p.priceMillions,
          },
        ]),
      );
      const mapPlayers = (ids: readonly string[]): TransferPlayerSummaryDto[] =>
        ids
          .map((id) => playerMap.get(id))
          .filter((p): p is TransferPlayerSummaryDto => p !== undefined);

      for (const o of humanOffers) {
        tradeOfferById.set(o.id, {
          offerId: o.id,
          proposingTeamId: o.proposingTeam.id,
          proposingTeamName: o.proposingTeam.name,
          proposingTeamCode: o.proposingTeam.code,
          receivingTeamId: o.receivingTeam.id,
          receivingTeamName: o.receivingTeam.name,
          receivingTeamCode: o.receivingTeam.code,
          offeredPlayers: mapPlayers(o.offeredPlayerIds),
          requestedPlayers: mapPlayers(o.requestedPlayerIds),
          cashOfferedMillions: o.cashOfferedMillions,
          cashRequestedMillions: o.cashRequestedMillions,
          status: o.status,
          counterChainDepth: o.counterChainDepth,
          note: o.responseNote,
        });
      }
    }

    return rows.reverse().flatMap((row): LeagueChatMessageDto[] => {
      const embeddedOfferId = extractTradeOfferId(row.content);
      if (embeddedOfferId !== null) {
        const tradeOffer = tradeOfferById.get(embeddedOfferId);
        // Si la oferta ya no existe o involucraba a CPU, no la mostramos en el chat
        if (!tradeOffer) {
          return [];
        }
        return [
          {
            id: row.id,
            leagueId: row.leagueId,
            userId: row.userId,
            username: row.user.profile?.username ?? row.user.email,
            userTag: row.user.profile?.tag ?? '#000000',
            userAvatarUrl: row.user.profile?.avatarUrl ?? null,
            leagueTeamId: row.leagueTeamId,
            teamCode: row.team?.code ?? null,
            content: '',
            tradeOffer,
            createdAt: row.createdAt.toISOString(),
          },
        ];
      }

      return [
        {
          id: row.id,
          leagueId: row.leagueId,
          userId: row.userId,
          username: row.user.profile?.username ?? row.user.email,
          userTag: row.user.profile?.tag ?? '#000000',
          userAvatarUrl: row.user.profile?.avatarUrl ?? null,
          leagueTeamId: row.leagueTeamId,
          teamCode: row.team?.code ?? null,
          content: row.content,
          tradeOffer: null,
          createdAt: row.createdAt.toISOString(),
        },
      ];
    });
  }

  async postMessage(params: {
    readonly leagueId: string;
    readonly userId: string;
    readonly leagueTeamId: string;
    readonly content: string;
  }): Promise<LeagueChatMessageDto> {
    const trimmed = params.content.trim();
    const safeContent =
      extractTradeOfferId(trimmed) !== null
        ? trimmed.replace(/^\[\[/, '[').replace(/\]\]$/, ']')
        : trimmed;

    const created = await this.prisma.client.leagueChatMessage.create({
      data: {
        leagueId: params.leagueId,
        userId: params.userId,
        leagueTeamId: params.leagueTeamId,
        content: safeContent,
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
      tradeOffer: null,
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
