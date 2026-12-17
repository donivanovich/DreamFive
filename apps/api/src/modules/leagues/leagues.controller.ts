import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type AuthUserDto,
  type CreateLeagueInput,
  createLeagueSchema,
  type LeagueAlertsResponseDto,
  type LeagueSummaryDto,
  type LeaveLeagueInput,
  leaveLeagueSchema,
  type TransferPresidencyInput,
  transferPresidencySchema,
  type UpdateLeagueRulesInput,
  updateLeagueRulesSchema,
} from '@dreamfive/shared';

import {
  CurrentMembership,
  CurrentUser,
  LeagueMemberGuard,
  type LeagueMembershipContext,
  LeaguePresidentGuard,
  SessionAuthGuard,
} from '../../common/auth.guards.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import { type LeagueDetailDto, LeaguesService } from './leagues.service.js';

@ApiTags('leagues')
@ApiBearerAuth()
@UseGuards(SessionAuthGuard)
@Controller('leagues')
export class LeaguesController {
  constructor(private readonly leaguesService: LeaguesService) {}

  @Get()
  listMyLeagues(@CurrentUser() user: AuthUserDto): Promise<readonly LeagueSummaryDto[]> {
    return this.leaguesService.listUserLeagues(user.id);
  }

  @Post()
  createLeague(
    @CurrentUser() user: AuthUserDto,
    @Body(new ZodValidationPipe(createLeagueSchema)) body: CreateLeagueInput,
  ) {
    return this.leaguesService.createLeague(user.id, body);
  }

  @Get(':leagueId')
  @UseGuards(LeagueMemberGuard)
  getLeagueDetail(
    @Param('leagueId') leagueId: string,
    @CurrentUser() user: AuthUserDto,
  ): Promise<LeagueDetailDto> {
    return this.leaguesService.getLeagueDetail(leagueId, user.id);
  }

  @Patch(':leagueId/settings')
  @UseGuards(LeaguePresidentGuard)
  updateLeagueSettings(
    @Param('leagueId') leagueId: string,
    @Body(new ZodValidationPipe(updateLeagueRulesSchema)) body: UpdateLeagueRulesInput,
  ) {
    return this.leaguesService.updateLeagueRules(leagueId, body);
  }

  @Post(':leagueId/leave')
  @UseGuards(LeagueMemberGuard)
  leaveLeague(
    @Param('leagueId') leagueId: string,
    @CurrentUser() user: AuthUserDto,
    @Body(new ZodValidationPipe(leaveLeagueSchema)) body: LeaveLeagueInput = {},
  ) {
    return this.leaguesService.leaveLeague(leagueId, user.id, body.successorUserId);
  }

  @Delete(':leagueId/members/:userId')
  @UseGuards(LeaguePresidentGuard)
  kickMember(
    @Param('leagueId') leagueId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser() user: AuthUserDto,
  ) {
    return this.leaguesService.kickMember(leagueId, user.id, targetUserId);
  }

  @Post(':leagueId/transfer-presidency')
  @UseGuards(LeaguePresidentGuard)
  transferPresidency(
    @Param('leagueId') leagueId: string,
    @CurrentUser() user: AuthUserDto,
    @Body(new ZodValidationPipe(transferPresidencySchema)) body: TransferPresidencyInput,
  ) {
    return this.leaguesService.transferPresidency(leagueId, user.id, body.newPresidentUserId);
  }

  @Get(':leagueId/alerts')
  @UseGuards(LeagueMemberGuard)
  getLeagueAlerts(
    @Param('leagueId') leagueId: string,
    @CurrentUser() user: AuthUserDto,
    @CurrentMembership() membership: LeagueMembershipContext,
  ): Promise<LeagueAlertsResponseDto> {
    return this.leaguesService.getActionableAlerts(leagueId, membership.leagueTeamId, user);
  }
}
