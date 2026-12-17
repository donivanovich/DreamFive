import { describe, expect, it } from 'vitest';

import {
  DEFAULT_LEAGUE_RULES_CONFIG,
  counterTransferOfferSchema,
  leaveLeagueSchema,
  parseLeagueRulesConfig,
  sendLeagueChatMessageSchema,
  signFreeAgentSchema,
  updateLeagueRulesSchema,
  updateTacticalPlanSchema,
  updateTrainingFocusSchema,
} from '../index.js';

describe('F1-F13 shared rules & schemas', () => {
  it('parseLeagueRulesConfig returns defaults and applies valid overrides', () => {
    expect(parseLeagueRulesConfig(null)).toEqual(DEFAULT_LEAGUE_RULES_CONFIG);
    const custom = parseLeagueRulesConfig({
      playoffsEnabled: false,
      winRewardPerDp: 150_000,
      maxTrainingSlots: 5,
    });
    expect(custom.playoffsEnabled).toBe(false);
    expect(custom.winRewardPerDp).toBe(150_000);
    expect(custom.maxTrainingSlots).toBe(5);
    expect(custom.waiversEnabled).toBe(true);
  });

  it('validates new Zod schemas for F2, F4, F5, F7, F8, F9, F10', () => {
    expect(updateTrainingFocusSchema.safeParse({ trainingFocus: 'DEFENSE' }).success).toBe(true);
    expect(updateTrainingFocusSchema.safeParse({ trainingFocus: null }).success).toBe(true);
    expect(updateTacticalPlanSchema.safeParse({ tacticalPlan: 'SHORT_ROTATION' }).success).toBe(
      true,
    );
    expect(
      signFreeAgentSchema.safeParse({
        dropPlayerInstanceId: 'pl_123456',
      }).success,
    ).toBe(true);
    expect(
      counterTransferOfferSchema.safeParse({
        offeredPlayerIds: ['p1'],
        requestedPlayerIds: ['p2'],
        cashOfferedMillions: 0.5,
        cashRequestedMillions: 0,
      }).success,
    ).toBe(true);
    expect(
      updateLeagueRulesSchema.safeParse({ playoffsEnabled: true, maxTrainingSlots: 4 }).success,
    ).toBe(true);
    expect(sendLeagueChatMessageSchema.safeParse({ content: 'Buena jornada!' }).success).toBe(true);
    expect(sendLeagueChatMessageSchema.safeParse({ content: '   ' }).success).toBe(false);
    expect(leaveLeagueSchema.safeParse({}).success).toBe(true);
  });
});
