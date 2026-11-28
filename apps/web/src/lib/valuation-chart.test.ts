import { describe, expect, it } from 'vitest';

import {
  buildValuationSeries,
  computeYAxisScale,
  parseRoundNumberFromReason,
  pickTopAxisLabelIndices,
} from './valuation-chart';

describe('valuation-chart helpers', () => {
  it('parses round numbers from Post-jornada and Round reasons', () => {
    expect(parseRoundNumberFromReason('Post-jornada 12')).toBe(12);
    expect(parseRoundNumberFromReason('post-jornada 3 (auto)')).toBe(3);
    expect(parseRoundNumberFromReason('Round 7')).toBe(7);
    expect(parseRoundNumberFromReason('Recálculo horario')).toBeNull();
  });

  it('builds a continuous per-round series including opening baseline, flat rounds, and trailing live updates', () => {
    const series = buildValuationSeries({
      currentPriceMillions: 22.4,
      recentStats: [
        { roundNumber: 3, fantasyPoints: 31.5, scheduledAt: '2026-11-28T18:00:00.000Z' },
        { roundNumber: 2, fantasyPoints: 18.0, scheduledAt: '2026-11-27T18:00:00.000Z' },
        { roundNumber: 1, fantasyPoints: 24.5, scheduledAt: '2026-11-26T18:00:00.000Z' },
      ],
      marketHistory: [
        {
          priceMillions: 22.4,
          deltaMillions: 0.6,
          reason: 'Recálculo horario (reprice-league-market)',
          recordedAt: '2026-11-28T20:00:00.000Z',
        },
        {
          priceMillions: 21.8,
          deltaMillions: 1.3,
          reason: 'Post-jornada 3',
          recordedAt: '2026-11-28T19:00:00.000Z',
        },
        {
          priceMillions: 20.5,
          deltaMillions: 0.5,
          reason: 'Post-jornada 1',
          recordedAt: '2026-11-26T19:00:00.000Z',
        },
      ],
      roundShortPrefix: 'J',
      roundFullPrefix: 'Jornada',
      startLabel: 'Inicio',
      currentLabel: 'Actual',
      noChangeLabel: 'Sin variación',
    });

    expect(series.map((p) => [p.label, p.priceMillions, p.deltaMillions])).toEqual([
      ['Inicio', 20, 0],
      ['J1', 20.5, 0.5],
      ['J2', 20.5, 0],
      ['J3', 21.8, 1.3],
      ['Actual', 22.4, 0.6],
    ]);
    expect(series[1]?.fantasyPoints).toBe(24.5);
    expect(series[2]?.fantasyPoints).toBe(18);
    expect(series[3]?.fantasyPoints).toBe(31.5);
  });

  it('falls back to chronological market history when no rounds have been played yet', () => {
    const series = buildValuationSeries({
      currentPriceMillions: 15.6,
      recentStats: [],
      marketHistory: [
        {
          priceMillions: 15.6,
          deltaMillions: 0.6,
          reason: 'Recálculo horario',
          recordedAt: '2026-11-28T12:00:00.000Z',
        },
      ],
      roundShortPrefix: 'R',
      roundFullPrefix: 'Round',
      startLabel: 'Start',
      currentLabel: 'Now',
      noChangeLabel: 'No change',
    });

    expect(series).toHaveLength(2);
    expect(series[0]?.priceMillions).toBe(15);
    expect(series[1]?.priceMillions).toBe(15.6);
  });

  it('computes clean Y-axis ticks starting at 0 for wide spans and zoomed baseline for narrow spans', () => {
    const wide = computeYAxisScale([5, 14, 28, 41]);
    expect(wide.min).toBe(0);
    expect(wide.ticks).toHaveLength(4);
    expect(wide.max).toBeGreaterThanOrEqual(41);

    const narrow = computeYAxisScale([30.2, 30.8, 31.1, 30.6]);
    expect(narrow.min).toBeGreaterThan(0);
    expect(narrow.min).toBeLessThan(30.2);
    expect(narrow.max).toBeGreaterThan(31.1);
    expect(narrow.ticks).toHaveLength(4);
  });

  it('selects evenly distributed top-axis label indices including first and last', () => {
    expect(pickTopAxisLabelIndices(4, 6)).toEqual([0, 1, 2, 3]);
    const sampled = pickTopAxisLabelIndices(25, 6);
    expect(sampled).toHaveLength(6);
    expect(sampled[0]).toBe(0);
    expect(sampled[sampled.length - 1]).toBe(24);
  });
});
