import type { z } from 'zod';

import type {
  AvailabilityStatus,
  InvitationStatus,
  LeagueMailCategory,
  LeagueRole,
  LeagueStatus,
  MarketMode,
  MatchStage,
  MatchStatus,
  PlayerRole,
  Position,
  SeasonAwardType,
  SeasonPhase,
  SeasonStatus,
  TacticalPlan,
  TrainingFocus,
  TransferStatus,
  UserAccountRole,
  WaiverClaimStatus,
} from '../enums/index.js';
import type { LeagueRulesConfig, ScoringWeightsConfig } from '../constants/index.js';
import type {
  advanceGameClockSchema,
  confirmEmailChangeSchema,
  confirmPasswordResetSchema,
  counterTransferOfferSchema,
  createLeagueSchema,
  createTransferOfferSchema,
  deleteAccountSchema,
  inviteByTagSchema,
  leaveLeagueSchema,
  loginSchema,
  registerSchema,
  requestEmailChangeSchema,
  requestForgotPasswordSchema,
  resendVerificationSchema,
  respondInvitationSchema,
  respondTransferOfferSchema,
  sendLeagueChatMessageSchema,
  signFreeAgentSchema,
  transferPresidencySchema,
  updateLeagueRulesSchema,
  updateLineupSchema,
  updatePreferencesSchema,
  updateProfileSchema,
  updateTacticalPlanSchema,
  updateTrainingFocusSchema,
  validatePasswordResetSchema,
  verifyEmailSchema,
} from '../schemas/index.js';

export type RegisterInput = z.infer<typeof registerSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResendVerificationInput = z.infer<typeof resendVerificationSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
export type RequestEmailChangeInput = z.infer<typeof requestEmailChangeSchema>;
export type ConfirmEmailChangeInput = z.infer<typeof confirmEmailChangeSchema>;
export type ValidatePasswordResetInput = z.infer<typeof validatePasswordResetSchema>;
export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;
export type RequestForgotPasswordInput = z.infer<typeof requestForgotPasswordSchema>;
export type CreateLeagueInput = z.infer<typeof createLeagueSchema>;
export type InviteByTagInput = z.infer<typeof inviteByTagSchema>;
export type RespondInvitationInput = z.infer<typeof respondInvitationSchema>;
export type UpdateLineupInput = z.infer<typeof updateLineupSchema>;
export type CreateTransferOfferInput = z.infer<typeof createTransferOfferSchema>;
export type RespondTransferOfferInput = z.infer<typeof respondTransferOfferSchema>;
export type AdvanceGameClockInput = z.infer<typeof advanceGameClockSchema>;
export type UpdateTrainingFocusInput = z.infer<typeof updateTrainingFocusSchema>;
export type SignFreeAgentInput = z.infer<typeof signFreeAgentSchema>;
export type CounterTransferOfferInput = z.infer<typeof counterTransferOfferSchema>;
export type UpdateTacticalPlanInput = z.infer<typeof updateTacticalPlanSchema>;
export type UpdateLeagueRulesInput = z.infer<typeof updateLeagueRulesSchema>;
export type SendLeagueChatMessageInput = z.infer<typeof sendLeagueChatMessageSchema>;
export type LeaveLeagueInput = z.infer<typeof leaveLeagueSchema>;
export type TransferPresidencyInput = z.infer<typeof transferPresidencySchema>;

export type ThemeMode = 'dark' | 'light';

export type AccentColor = 'orange' | 'blue' | 'green' | 'red' | 'pink' | 'purple';

export type AppLanguage = 'en' | 'es';

export interface UserPreferencesDto {
  readonly tradeAlerts: boolean;
  readonly injuryAlerts: boolean;
  readonly lineupReminder: boolean;
  readonly compactTables: boolean;
  readonly themeMode: ThemeMode;
  readonly accentColor: AccentColor;
  readonly language: AppLanguage;
}

export interface AuthUserDto {
  readonly id: string;
  readonly email: string;
  readonly role: UserAccountRole;
  readonly username: string;
  readonly tag: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  readonly emailVerified: boolean;
  readonly pendingEmail: string | null;
  readonly createdAt: string;
  readonly preferences: UserPreferencesDto;
}

export interface RegisterPendingResponseDto {
  readonly requiresEmailVerification: true;
  readonly email: string;
  readonly expiresAt: string;
}

export interface EmailChangeRequestResponseDto {
  readonly pendingEmail: string;
  readonly expiresAt: string;
}

export interface PasswordResetRequestResponseDto {
  readonly sent: true;
  readonly email: string;
  readonly expiresAt: string;
}

export interface ForgotPasswordRequestResponseDto {
  readonly sent: true;
  readonly expiresAt: string;
  readonly cooldownSeconds: number;
}

export interface PasswordResetValidationDto {
  readonly valid: boolean;
  readonly email?: string;
  readonly reason?: 'MISSING' | 'INVALID' | 'EXPIRED' | 'USED';
}

export interface AuthResponseDto {
  readonly user: AuthUserDto;
  readonly accessToken: string;
}

export interface LeagueCatchUpProgressDto {
  readonly inProgress: boolean;
  readonly completedRounds: number;
  readonly targetRounds: number;
  readonly matchesSimulated: number;
  readonly totalDueMatches: number;
  readonly percent: number;
  readonly currentRoundNumber: number;
}

export interface LeagueSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly status: LeagueStatus;
  readonly marketMode: MarketMode;
  readonly userRole: LeagueRole;
  readonly participantsCount: number;
  readonly maxParticipants: number;
  readonly seasonNumber: number;
  readonly seasonName: string;
  readonly currentRoundNumber: number;
  readonly totalRounds: number;
  readonly gameClockAt: string;
  readonly userTeamId: string;
  readonly userTeamName: string;
  readonly userTeamCode: string;
  readonly userRank: number;
  readonly userTotalFp: number;
  readonly userLastRoundFp: number;
  readonly userAvgFp: number;
  readonly userBudgetMillions: number;
  readonly catchUpProgress?: LeagueCatchUpProgressDto | null;
}

export interface PlayerInstanceDto {
  readonly id: string;
  readonly templatePlayerId: string | null;
  readonly name: string;
  readonly initials: string;
  readonly position: Position;
  readonly role: PlayerRole;
  readonly age: number;
  readonly currentTeamId: string;
  readonly teamName: string;
  readonly teamCode: string;
  readonly priceMillions: number;
  readonly priceDeltaMillions: number;
  readonly status: AvailabilityStatus;
  readonly statusNote: string | null;
  readonly gamesOutRemaining: number;
  readonly overallRating: number;
  readonly offense: number;
  readonly defense: number;
  readonly playmaking: number;
  readonly rebounding: number;
  readonly athleticism: number;
  readonly iq: number;
  readonly seasonGamesPlayed: number;
  readonly seasonFantasyPoints: number;
  readonly seasonPtsAvg: number;
  readonly seasonRebAvg: number;
  readonly seasonAstAvg: number;
  readonly isRetired?: boolean;
  readonly trainingFocus?: TrainingFocus | null;
}

export interface PlayerMatchStatDpBreakdownDto {
  readonly pts: number;
  readonly reb: number;
  readonly ast: number;
  readonly stl: number;
  readonly blk: number;
  readonly td: number;
  readonly tov: number;
  readonly pf: number;
  readonly tf: number;
  readonly ft1: number;
  readonly ft2: number;
  readonly minutes: number;
}

export interface PlayerDetailMatchStatDto {
  readonly matchId: string;
  readonly roundNumber: number;
  readonly scheduledAt: string;
  readonly teamCode: string;
  readonly opponentTeamId: string;
  readonly opponentTeamCode: string;
  readonly opponentTeamName: string;
  readonly isHome: boolean;
  readonly teamScore: number | null;
  readonly opponentScore: number | null;
  readonly minutes: number;
  readonly pts: number;
  readonly reb: number;
  readonly ast: number;
  readonly stl: number;
  readonly blk: number;
  readonly td: number;
  readonly tov: number;
  readonly pf: number;
  readonly tf: number;
  readonly ft1: number;
  readonly ft2: number;
  readonly fantasyPoints: number;
  readonly wasStarter: boolean;
  readonly ejected: boolean;
  readonly disqualified: boolean;
  readonly disqualificationReason: string | null;
  readonly injured: boolean;
  readonly dpBreakdown: PlayerMatchStatDpBreakdownDto;
}

export interface PlayerDetailResponseDto {
  readonly player: PlayerInstanceDto;
  readonly scoringWeights: ScoringWeightsConfig;
  readonly recentStats: readonly PlayerDetailMatchStatDto[];
  readonly marketHistory: readonly {
    readonly priceMillions: number;
    readonly deltaMillions: number;
    readonly reason: string;
    readonly recordedAt: string;
  }[];
}

export interface LeagueMailDto {
  readonly id: string;
  readonly leagueId: string;
  readonly seasonId: string;
  readonly leagueTeamId: string;
  readonly roundNumber: number | null;
  readonly category: LeagueMailCategory;
  readonly subject: string;
  readonly body: string;
  readonly metadata: Record<string, unknown> | null;
  readonly isRead: boolean;
  readonly createdAt: string;
}

export interface LeagueMailListResponseDto {
  readonly unreadCount: number;
  readonly items: readonly LeagueMailDto[];
}

export interface LineupAutoSubEntryDto {
  readonly position: Position;
  readonly originalPlayerId: string;
  readonly originalPlayerName: string;
  readonly substitutePlayerId: string;
  readonly substitutePlayerName: string;
  readonly reason: AvailabilityStatus;
}

export interface LineupDto {
  readonly roundNumber: number;
  readonly isLocked: boolean;
  readonly lockMinutesBeforeTipoff: number;
  readonly pgPlayerId: string | null;
  readonly sgPlayerId: string | null;
  readonly sfPlayerId: string | null;
  readonly pfPlayerId: string | null;
  readonly cPlayerId: string | null;
  readonly backupPgPlayerId?: string | null;
  readonly backupSgPlayerId?: string | null;
  readonly backupSfPlayerId?: string | null;
  readonly backupPfPlayerId?: string | null;
  readonly backupCPlayerId?: string | null;
  readonly autoSubLog?: readonly LineupAutoSubEntryDto[];
  readonly updatedAt: string;
}

export interface StandingEntryDto {
  readonly rank: number;
  readonly leagueTeamId: string;
  readonly teamName: string;
  readonly teamCode: string;
  readonly isCpuControlled: boolean;
  readonly managerUsername: string | null;
  readonly managerTag: string | null;
  readonly managerAvatarUrl: string | null;
  readonly isUserTeam: boolean;
  readonly fantasyPoints: number;
  readonly lastRoundFp: number;
  readonly avgFp: number;
  readonly wins: number;
  readonly losses: number;
  readonly lastFive: readonly ('W' | 'L')[];
}

export type PlayerSortField =
  | 'name'
  | 'position'
  | 'role'
  | 'status'
  | 'pts'
  | 'reb'
  | 'ast'
  | 'fp'
  | 'price'
  | 'delta'
  | 'overall';

export interface MatchFixtureDto {
  readonly id: string;
  readonly roundNumber: number;
  readonly stage?: MatchStage;
  readonly bracketSlot?: number | null;
  readonly scheduledAt: string;
  readonly simulatedAt: string | null;
  readonly status: MatchStatus;
  readonly homeTeamId: string;
  readonly homeTeamName: string;
  readonly homeTeamCode: string;
  readonly homeScore: number | null;
  readonly awayTeamId: string;
  readonly awayTeamName: string;
  readonly awayTeamCode: string;
  readonly awayScore: number | null;
  readonly overtimeCount: number;
  readonly winRewardMillions?: number | null;
}

export interface PlayerMatchStatDto {
  readonly playerInstanceId: string;
  readonly playerName: string;
  readonly position: Position;
  readonly leagueTeamId: string;
  readonly teamCode: string;
  readonly minutes: number;
  readonly pts: number;
  readonly reb: number;
  readonly ast: number;
  readonly stl: number;
  readonly blk: number;
  readonly td: number;
  readonly tov: number;
  readonly pf: number;
  readonly tf: number;
  readonly ft1: number;
  readonly ft2: number;
  readonly fantasyPoints: number;
  readonly wasStarter: boolean;
  readonly ejected: boolean;
  readonly disqualified: boolean;
  readonly disqualificationReason: string | null;
  readonly injured: boolean;
}

export interface TeamMatchStatDto {
  readonly leagueTeamId: string;
  readonly teamName: string;
  readonly teamCode: string;
  readonly pts: number;
  readonly reb: number;
  readonly ast: number;
  readonly stl: number;
  readonly blk: number;
  readonly tov: number;
  readonly pf: number;
}

export interface MatchEventDto {
  readonly id: string;
  readonly quarter: number;
  readonly clockLabel: string;
  readonly eventType: string;
  readonly description: string;
}

export interface MatchDetailDto {
  readonly match: MatchFixtureDto;
  readonly teamStats: readonly TeamMatchStatDto[];
  readonly playerStats: readonly PlayerMatchStatDto[];
  readonly events: readonly MatchEventDto[];
}

export interface TransferPlayerSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly position: Position;
  readonly role: PlayerRole;
  readonly priceMillions: number;
}

export type TransferBlockReason = 'REJECTED_OFFER' | 'RECENT_TRADE_ACQUISITION';

export interface TransferBlockedPlayerDto {
  readonly playerId: string;
  readonly playerName: string;
  readonly reason: TransferBlockReason;
  readonly remainingMatches: number;
  readonly unlocksAtTeamMatches: number;
}

export interface TransferOfferDto {
  readonly id: string;
  readonly leagueId: string;
  readonly proposingTeamId: string;
  readonly proposingTeamName: string;
  readonly proposingTeamCode: string;
  readonly receivingTeamId: string;
  readonly receivingTeamName: string;
  readonly receivingTeamCode: string;
  readonly isProposingCpu: boolean;
  readonly isReceivingCpu: boolean;
  readonly offeredPlayers: readonly TransferPlayerSummaryDto[];
  readonly requestedPlayers: readonly TransferPlayerSummaryDto[];
  readonly cashOfferedMillions: number;
  readonly cashRequestedMillions: number;
  readonly status: TransferStatus;
  readonly responseNote: string | null;
  readonly parentOfferId?: string | null;
  readonly counterChainDepth?: number;
  readonly createdAt: string;
  readonly respondedAt: string | null;
}

export interface LeagueInvitationDto {
  readonly id: string;
  readonly leagueId: string;
  readonly leagueName: string;
  readonly invitedByUsername: string;
  readonly invitedTag: string;
  readonly status: InvitationStatus;
  readonly createdAt: string;
}

export interface SeasonSummaryDto {
  readonly id: string;
  readonly seasonNumber: number;
  readonly name: string;
  readonly calendarYear: number;
  readonly calendarMonth: number;
  readonly daysInMonth: number;
  readonly totalRounds: number;
  readonly currentRoundNumber: number;
  readonly status: SeasonStatus;
  readonly phase?: SeasonPhase;
  readonly championTeamId?: string | null;
  readonly championTeamName?: string | null;
  readonly championTeamCode?: string | null;
  readonly startedAt: string;
  readonly endedAt: string | null;
}

export interface SimulationJobDto {
  readonly id: string;
  readonly jobType: string;
  readonly targetRound: number | null;
  readonly targetMatchId: string | null;
  readonly status: string;
  readonly seed: string;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly errorMessage: string | null;
}

export interface DevLeagueStatusDto {
  readonly leagueId: string;
  readonly leagueName: string;
  readonly serverTimeIso: string;
  readonly serverTimeZone: string;
  readonly gameClockAt: string;
  readonly isAccelerated: boolean;
  readonly workerOnline: boolean;
  readonly season: SeasonSummaryDto;
  readonly scheduledMatchesRemaining: number;
  readonly completedMatchesCount: number;
  readonly nextScheduledRound: number | null;
  readonly nextScheduledMatchAt: string | null;
  readonly nextScheduledMatchLabel: string | null;
  readonly pendingJobsCount: number;
  readonly recentJobs: readonly SimulationJobDto[];
}

export interface RealtimeLeagueEventPayload {
  readonly leagueId: string;
  readonly eventType: string;
  readonly roundNumber?: number;
  readonly matchId?: string;
  readonly timestamp: string;
}

export interface AccountDeletionCandidateDto {
  readonly userId: string;
  readonly username: string;
  readonly tag: string;
  readonly teamName: string;
  readonly teamCode: string;
}

export interface AccountDeletionPresidedLeagueDto {
  readonly leagueId: string;
  readonly leagueName: string;
  readonly candidates: readonly AccountDeletionCandidateDto[];
}

export interface AccountDeletionContextDto {
  readonly presidedLeagues: readonly AccountDeletionPresidedLeagueDto[];
}

export interface SyncClockResponseDto {
  readonly previousGameClockAt: string;
  readonly newGameClockAt: string;
  readonly activeSeasonNumber: number;
  readonly activeSeasonName: string;
  readonly currentRoundNumber: number;
  readonly deletedFutureSeasonsCount: number;
  readonly revertedMatchesCount: number;
}

// --- DTOs para F1–F13 -------------------------------------------------------

export interface SeasonAwardDto {
  readonly id: string;
  readonly seasonId: string;
  readonly seasonNumber: number;
  readonly seasonName: string;
  readonly awardType: SeasonAwardType;
  readonly playerInstanceId: string;
  readonly playerName: string;
  readonly playerPosition: Position;
  readonly leagueTeamId: string;
  readonly teamName: string;
  readonly teamCode: string;
  readonly metricValue: number;
  readonly summary: string;
  readonly rewardMillions: number;
}

export interface PlayoffBracketMatchDto {
  readonly matchId: string;
  readonly stage: MatchStage;
  readonly roundNumber: number;
  readonly bracketSlot: number;
  readonly status: MatchStatus;
  readonly scheduledAt: string;
  readonly homeTeamId: string;
  readonly homeTeamName: string;
  readonly homeTeamCode: string;
  readonly homeSeed: number | null;
  readonly homeScore: number | null;
  readonly awayTeamId: string;
  readonly awayTeamName: string;
  readonly awayTeamCode: string;
  readonly awaySeed: number | null;
  readonly awayScore: number | null;
  readonly winnerTeamId: string | null;
}

export interface PlayoffBracketDto {
  readonly seasonId: string;
  readonly seasonName: string;
  readonly phase: SeasonPhase;
  readonly playoffsEnabled: boolean;
  readonly championTeamId: string | null;
  readonly championTeamName: string | null;
  readonly championTeamCode: string | null;
  readonly quarterfinals: readonly PlayoffBracketMatchDto[];
  readonly semifinals: readonly PlayoffBracketMatchDto[];
  readonly final: PlayoffBracketMatchDto | null;
}

export interface FreeAgentDto {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly position: Position;
  readonly role: PlayerRole;
  readonly age: number;
  readonly priceMillions: number;
  readonly overallRating: number;
  readonly offense: number;
  readonly defense: number;
  readonly playmaking: number;
  readonly rebounding: number;
  readonly athleticism: number;
  readonly iq: number;
  readonly listedAt: string;
}

export interface WaiverClaimDto {
  readonly id: string;
  readonly freeAgentId: string;
  readonly freeAgentName: string;
  readonly freeAgentPosition: Position;
  readonly dropPlayerInstanceId: string;
  readonly bidMillions: number;
  readonly status: WaiverClaimStatus;
  readonly createdAt: string;
}

export interface LeagueChatTradeOfferDto {
  readonly offerId: string;
  readonly proposingTeamId: string;
  readonly proposingTeamName: string;
  readonly proposingTeamCode: string;
  readonly receivingTeamId: string;
  readonly receivingTeamName: string;
  readonly receivingTeamCode: string;
  readonly offeredPlayers: readonly TransferPlayerSummaryDto[];
  readonly requestedPlayers: readonly TransferPlayerSummaryDto[];
  readonly cashOfferedMillions: number;
  readonly cashRequestedMillions: number;
  readonly status: TransferStatus;
  readonly counterChainDepth: number;
  readonly note: string | null;
}

export interface LeagueChatMessageDto {
  readonly id: string;
  readonly leagueId: string;
  readonly userId: string;
  readonly username: string;
  readonly userTag: string;
  readonly userAvatarUrl: string | null;
  readonly leagueTeamId: string | null;
  readonly teamCode: string | null;
  readonly content: string;
  readonly tradeOffer?: LeagueChatTradeOfferDto | null;
  readonly createdAt: string;
}

export interface LeagueAlertItemDto {
  readonly id: string;
  readonly type: 'TRADE' | 'INJURY' | 'LINEUP';
  readonly severity: 'info' | 'warning' | 'danger';
  readonly title: string;
  readonly message: string;
  readonly actionPath: string;
  readonly createdAt: string;
}

export interface LeagueAlertsResponseDto {
  readonly items: readonly LeagueAlertItemDto[];
  readonly counts: {
    readonly trade: number;
    readonly injury: number;
    readonly lineup: number;
    readonly total: number;
  };
}

export interface LeagueAnalyticsDto {
  readonly seasonId: string;
  readonly seasonName: string;
  readonly leadersByFp: readonly PlayerInstanceDto[];
  readonly leadersByPts: readonly PlayerInstanceDto[];
  readonly leadersByReb: readonly PlayerInstanceDto[];
  readonly leadersByAst: readonly PlayerInstanceDto[];
  readonly leadersByDefense: readonly {
    readonly playerId: string;
    readonly name: string;
    readonly position: Position;
    readonly teamCode: string;
    readonly stlTotal: number;
    readonly blkTotal: number;
    readonly defScore: number;
  }[];
  readonly medicalReport: readonly {
    readonly playerId: string;
    readonly name: string;
    readonly position: Position;
    readonly teamCode: string;
    readonly status: AvailabilityStatus;
    readonly statusNote: string | null;
    readonly gamesOutRemaining: number;
  }[];
  readonly userTeamRoundTrend: readonly {
    readonly roundNumber: number;
    readonly totalFp: number;
  }[];
  readonly userPositionalContribution: readonly {
    readonly position: Position;
    readonly totalFp: number;
    readonly sharePercent: number;
  }[];
  readonly tacticalPlan: TacticalPlan;
  readonly rules: LeagueRulesConfig;
}

export interface LeagueRecordsArchiveDto {
  readonly seasons: readonly SeasonSummaryDto[];
  readonly awards: readonly SeasonAwardDto[];
  readonly highestRoundScore: {
    readonly seasonName: string;
    readonly roundNumber: number;
    readonly teamName: string;
    readonly teamCode: string;
    readonly totalFp: number;
  } | null;
  readonly allTimeTopPlayers: readonly {
    readonly playerInstanceId: string;
    readonly name: string;
    readonly position: Position;
    readonly teamCode: string;
    readonly totalFp: number;
    readonly gamesPlayed: number;
    readonly avgFp: number;
  }[];
  readonly championshipTally: readonly {
    readonly leagueTeamId: string;
    readonly teamName: string;
    readonly teamCode: string;
    readonly titles: number;
  }[];
}
