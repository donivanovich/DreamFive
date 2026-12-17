import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type AuthUserDto,
  type LeagueChatMessageDto,
  type SendLeagueChatMessageInput,
  sendLeagueChatMessageSchema,
} from '@dreamfive/shared';

import {
  CurrentMembership,
  CurrentUser,
  LeagueMemberGuard,
  type LeagueMembershipContext,
  RateLimitGuard,
} from '../../common/auth.guards.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { LeagueChatService } from './league-chat.service.js';

@ApiTags('league-chat')
@ApiBearerAuth()
@UseGuards(LeagueMemberGuard)
@Controller('leagues/:leagueId/chat')
export class LeagueChatController {
  constructor(private readonly chatService: LeagueChatService) {}

  @Get()
  listMessages(
    @Param('leagueId') leagueId: string,
    @Query('limit') limitRaw?: string,
  ): Promise<readonly LeagueChatMessageDto[]> {
    const limit = limitRaw ? Number(limitRaw) : undefined;
    return this.chatService.listMessages(
      leagueId,
      limit !== undefined && Number.isFinite(limit) ? limit : 80,
    );
  }

  @Post()
  @UseGuards(RateLimitGuard)
  postMessage(
    @Param('leagueId') leagueId: string,
    @CurrentUser() user: AuthUserDto,
    @CurrentMembership() membership: LeagueMembershipContext,
    @Body(new ZodValidationPipe(sendLeagueChatMessageSchema)) body: SendLeagueChatMessageInput,
  ): Promise<LeagueChatMessageDto> {
    return this.chatService.postMessage({
      leagueId,
      userId: user.id,
      leagueTeamId: membership.leagueTeamId,
      content: body.content,
    });
  }
}
