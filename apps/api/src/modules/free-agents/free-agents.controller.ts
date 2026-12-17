import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type Position, type SignFreeAgentInput, signFreeAgentSchema } from '@dreamfive/shared';

import {
  CurrentMembership,
  LeagueMemberGuard,
  type LeagueMembershipContext,
  RateLimitGuard,
} from '../../common/auth.guards.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { FreeAgentsService } from './free-agents.service.js';

@ApiTags('free-agents')
@ApiBearerAuth()
@UseGuards(LeagueMemberGuard)
@Controller('leagues/:leagueId/free-agents')
export class FreeAgentsController {
  constructor(private readonly freeAgentsService: FreeAgentsService) {}

  @Get()
  listFreeAgents(
    @Param('leagueId') leagueId: string,
    @CurrentMembership() membership: LeagueMembershipContext,
    @Query('position') position?: Position,
  ) {
    return this.freeAgentsService.listFreeAgents(leagueId, membership.leagueTeamId, position);
  }

  @Post(':freeAgentId/sign')
  @UseGuards(RateLimitGuard)
  signFreeAgent(
    @Param('leagueId') leagueId: string,
    @Param('freeAgentId') freeAgentId: string,
    @CurrentMembership() membership: LeagueMembershipContext,
    @Body(new ZodValidationPipe(signFreeAgentSchema)) body: SignFreeAgentInput,
  ) {
    return this.freeAgentsService.signFreeAgent({
      leagueId,
      leagueTeamId: membership.leagueTeamId,
      freeAgentId,
      input: body,
    });
  }
}
