import type { PlayerDetailMatchStatDto } from '@dreamfive/shared';

export interface MarketHistoryEntryInput {
  readonly priceMillions: number;
  readonly deltaMillions: number;
  readonly reason: string;
  readonly recordedAt: string;
}

export interface ValuationChartPoint {
  readonly id: string;
  readonly label: string;
  readonly fullLabel: string;
  readonly roundNumber: number | null;
  readonly priceMillions: number;
  readonly deltaMillions: number;
  readonly reason: string;
  readonly recordedAt: string | null;
  readonly fantasyPoints: number | null;
}

export interface YAxisScale {
  readonly min: number;
  readonly max: number;
  readonly ticks: readonly number[];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function parseRoundNumberFromReason(reason: string): number | null {
  const match = /\b(?:post-jornada|jornada|round)\s+(\d+)\b/i.exec(reason);
  if (!match?.[1]) {
    return null;
  }
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

/**
 * Construye una serie cronológica de valoración por cada jornada disputada.
 * - Combina los registros `Post-jornada N` de `marketHistory` con todas las jornadas jugadas en `recentStats`.
 * - En jornadas donde el valor no varió (>= 0.05M) mantiene el precio vigente con `deltaMillions: 0`
 *   para mostrar una evolución continua sin huecos.
 * - Incluye un punto inicial (`Inicio` / `Start`) para reflejar el salto desde el precio base en J1.
 */
export function buildValuationSeries(params: {
  readonly currentPriceMillions: number;
  readonly recentStats: readonly Pick<
    PlayerDetailMatchStatDto,
    'roundNumber' | 'fantasyPoints' | 'scheduledAt'
  >[];
  readonly marketHistory: readonly MarketHistoryEntryInput[];
  readonly roundShortPrefix: string;
  readonly roundFullPrefix: string;
  readonly startLabel: string;
  readonly currentLabel: string;
  readonly noChangeLabel: string;
}): readonly ValuationChartPoint[] {
  const {
    currentPriceMillions,
    recentStats,
    marketHistory,
    roundShortPrefix,
    roundFullPrefix,
    startLabel,
    currentLabel,
    noChangeLabel,
  } = params;

  const chronoHistory = [...marketHistory].sort(
    (a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt),
  );

  const statByRound = new Map<
    number,
    Pick<PlayerDetailMatchStatDto, 'roundNumber' | 'fantasyPoints' | 'scheduledAt'>
  >();
  for (const stat of recentStats) {
    statByRound.set(stat.roundNumber, stat);
  }

  const historyByRound = new Map<number, MarketHistoryEntryInput>();
  const nonRoundHistory: MarketHistoryEntryInput[] = [];
  for (const entry of chronoHistory) {
    const parsedRound = parseRoundNumberFromReason(entry.reason);
    if (parsedRound !== null) {
      historyByRound.set(parsedRound, entry);
    } else {
      nonRoundHistory.push(entry);
    }
  }

  const roundNumbersSet = new Set<number>([...statByRound.keys(), ...historyByRound.keys()]);
  const sortedRounds = [...roundNumbersSet].sort((a, b) => a - b);

  // Caso 1: hay al menos una jornada disputada o valoración post-jornada registrada
  if (sortedRounds.length > 0) {
    const firstHistory = chronoHistory[0];
    const baselinePrice = firstHistory
      ? round2(Math.max(0.1, firstHistory.priceMillions - firstHistory.deltaMillions))
      : round2(currentPriceMillions);

    const points: ValuationChartPoint[] = [
      {
        id: 'start',
        label: startLabel,
        fullLabel: startLabel,
        roundNumber: 0,
        priceMillions: baselinePrice,
        deltaMillions: 0,
        reason: startLabel,
        recordedAt: null,
        fantasyPoints: null,
      },
    ];

    let runningPrice = baselinePrice;
    for (const roundNumber of sortedRounds) {
      const roundHistory = historyByRound.get(roundNumber);
      const roundStat = statByRound.get(roundNumber);

      if (roundHistory) {
        const nextPrice = round2(roundHistory.priceMillions);
        const delta = round2(roundHistory.deltaMillions);
        runningPrice = nextPrice;
        points.push({
          id: `round-${String(roundNumber)}`,
          label: `${roundShortPrefix}${String(roundNumber)}`,
          fullLabel: `${roundFullPrefix} ${String(roundNumber)}`,
          roundNumber,
          priceMillions: nextPrice,
          deltaMillions: delta,
          reason: roundHistory.reason,
          recordedAt: roundHistory.recordedAt,
          fantasyPoints: roundStat ? roundStat.fantasyPoints : null,
        });
      } else {
        points.push({
          id: `round-${String(roundNumber)}`,
          label: `${roundShortPrefix}${String(roundNumber)}`,
          fullLabel: `${roundFullPrefix} ${String(roundNumber)}`,
          roundNumber,
          priceMillions: runningPrice,
          deltaMillions: 0,
          reason: noChangeLabel,
          recordedAt: roundStat?.scheduledAt ?? null,
          fantasyPoints: roundStat ? roundStat.fantasyPoints : null,
        });
      }
    }

    // Si hubo un reajuste horario o manual posterior a la última jornada que cambió el precio actual,
    // añadimos el punto vigente para que el extremo derecho coincida siempre con el precio mostrado.
    const lastRoundPoint = points[points.length - 1];
    const lastNonRound = nonRoundHistory[nonRoundHistory.length - 1];
    if (
      lastRoundPoint &&
      Math.abs(round2(currentPriceMillions) - lastRoundPoint.priceMillions) >= 0.05
    ) {
      const targetPrice = round2(currentPriceMillions);
      const delta = round2(targetPrice - lastRoundPoint.priceMillions);
      points.push({
        id: 'current',
        label: currentLabel,
        fullLabel: currentLabel,
        roundNumber: null,
        priceMillions: targetPrice,
        deltaMillions: delta,
        reason: lastNonRound?.reason ?? currentLabel,
        recordedAt: lastNonRound?.recordedAt ?? null,
        fantasyPoints: null,
      });
    }

    return points;
  }

  // Caso 2: aún no se ha jugado ninguna jornada, pero existen actualizaciones de mercado (p. ej. recálculo horario)
  if (chronoHistory.length > 0) {
    const first = chronoHistory[0];
    if (!first) {
      return [];
    }
    const baselinePrice = round2(Math.max(0.1, first.priceMillions - first.deltaMillions));
    const points: ValuationChartPoint[] = [
      {
        id: 'start',
        label: startLabel,
        fullLabel: startLabel,
        roundNumber: 0,
        priceMillions: baselinePrice,
        deltaMillions: 0,
        reason: startLabel,
        recordedAt: null,
        fantasyPoints: null,
      },
    ];

    chronoHistory.forEach((entry, idx) => {
      const dateLabel = formatShortDate(entry.recordedAt) || `#${String(idx + 1)}`;
      points.push({
        id: `hist-${String(idx)}`,
        label: dateLabel,
        fullLabel: entry.reason,
        roundNumber: null,
        priceMillions: round2(entry.priceMillions),
        deltaMillions: round2(entry.deltaMillions),
        reason: entry.reason,
        recordedAt: entry.recordedAt,
        fantasyPoints: null,
      });
    });

    return points;
  }

  return [];
}

const NICE_STEPS = [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50] as const;

export function computeYAxisScale(values: readonly number[], tickCount = 4): YAxisScale {
  if (values.length === 0) {
    return { min: 0, max: 10, ticks: [2.5, 5, 7.5, 10] };
  }

  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const span = rawMax - rawMin;

  // Si la variación es pequeña respecto al valor absoluto, acercamos el suelo para apreciar los movimientos
  // manteniendo igualmente un buen relleno inferior bajo la curva.
  const useZeroFloor = rawMin <= 4 || span >= rawMax * 0.35;
  const paddedMin = useZeroFloor ? 0 : Math.max(0, rawMin - Math.max(span * 0.85, rawMax * 0.12));
  const paddedMax = rawMax + Math.max(span * 0.15, rawMax * 0.04, 0.5);

  const roughStep = Math.max(0.25, (paddedMax - paddedMin) / tickCount);
  const step =
    NICE_STEPS.find((candidate) => candidate >= roughStep) ?? Math.ceil(roughStep / 10) * 10;

  const min = useZeroFloor ? 0 : Math.max(0, Math.floor(paddedMin / step) * step);
  const maxCandidate = Math.ceil(paddedMax / step) * step;
  const max = Math.max(min + step * tickCount, maxCandidate);

  const ticks: number[] = [];
  const totalSpan = max - min;
  for (let i = 1; i <= tickCount; i += 1) {
    ticks.push(round2(min + (totalSpan * i) / tickCount));
  }

  return { min, max, ticks };
}

export function pickTopAxisLabelIndices(totalPoints: number, maxLabels = 6): readonly number[] {
  if (totalPoints <= 0) {
    return [];
  }
  if (totalPoints <= maxLabels) {
    return Array.from({ length: totalPoints }, (_, idx) => idx);
  }

  const indices = new Set<number>([0, totalPoints - 1]);
  const slots = maxLabels - 1;
  for (let i = 1; i < slots; i += 1) {
    indices.add(Math.round((i * (totalPoints - 1)) / slots));
  }

  return [...indices].sort((a, b) => a - b);
}
