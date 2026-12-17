import { Body, Controller, Get, Param, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type UpdateTacticalPlanInput, updateTacticalPlanSchema } from '@dreamfive/shared';

import {
  CurrentMembership,
  LeagueMemberGuard,
  type LeagueMembershipContext,
} from '../../common/auth.guards.js';
import { ZodValidationPipe } from '../../common/zod-validation.pipe.js';
import {
  type LeagueTeamDetailDto,
  type LeagueTeamSummaryDto,
  TeamsService,
} from './teams.service.js';

@ApiTags('teams')
@ApiBearerAuth()
@UseGuards(LeagueMemberGuard)
@Controller('leagues/:leagueId/teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  listTeams(
    @Param('leagueId') leagueId: string,
    @CurrentMembership() membership: LeagueMembershipContext,
  ): Promise<readonly LeagueTeamSummaryDto[]> {
    return this.teamsService.listLeagueTeams(leagueId, membership.leagueTeamId);
  }

  @Put('tactics')
  updateMyTacticalPlan(
    @Param('leagueId') leagueId: string,
    @CurrentMembership() membership: LeagueMembershipContext,
    @Body(new ZodValidationPipe(updateTacticalPlanSchema)) body: UpdateTacticalPlanInput,
  ) {
    return this.teamsService.updateTeamTacticalPlan(
      leagueId,
      membership.leagueTeamId,
      body.tacticalPlan,
    );
  }

  @Get(':teamId')
  getTeamDetail(
    @Param('leagueId') leagueId: string,
    @Param('teamId') teamId: string,
    @CurrentMembership() membership: LeagueMembershipContext,
  ): Promise<LeagueTeamDetailDto> {
    return this.teamsService.getTeamDetail(leagueId, teamId, membership.leagueTeamId);
  }
}
