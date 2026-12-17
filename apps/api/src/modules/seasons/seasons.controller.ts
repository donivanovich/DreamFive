import { Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type {
  LeagueRecordsArchiveDto,
  PlayoffBracketDto,
  SeasonSummaryDto,
} from '@dreamfive/shared';

import { AdminSimulationGuard, LeagueMemberGuard } from '../../common/auth.guards.js';
import { SeasonsService } from './seasons.service.js';

@ApiTags('seasons')
@ApiBearerAuth()
@Controller('leagues/:leagueId/seasons')
export class SeasonsController {
  constructor(private readonly seasonsService: SeasonsService) {}

  @Get()
  @UseGuards(LeagueMemberGuard)
  listSeasons(@Param('leagueId') leagueId: string): Promise<readonly SeasonSummaryDto[]> {
    return this.seasonsService.listSeasons(leagueId);
  }

  @Get('playoffs')
  @UseGuards(LeagueMemberGuard)
  getPlayoffs(
    @Param('leagueId') leagueId: string,
    @Query('seasonId') seasonId?: string,
  ): Promise<PlayoffBracketDto> {
    return this.seasonsService.getPlayoffBracket(leagueId, seasonId);
  }

  @Get('archive')
  @UseGuards(LeagueMemberGuard)
  getArchive(@Param('leagueId') leagueId: string): Promise<LeagueRecordsArchiveDto> {
    return this.seasonsService.getLeagueRecordsArchive(leagueId);
  }

  @Post('advance')
  @UseGuards(AdminSimulationGuard)
  advanceSeason(@Param('leagueId') leagueId: string) {
    return this.seasonsService.rollOverSeason(leagueId);
  }
}
