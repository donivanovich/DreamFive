import type { PlayerDetailMatchStatDto } from '@dreamfive/shared';
import { type MouseEvent, type TouchEvent, useId, useMemo, useState } from 'react';

import { TrendDeltaBadge } from '@/components/players/PlayerBadges';
import { Badge } from '@/components/ui/Badge';
import { useI18n } from '@/hooks/use-i18n';
import { formatDeltaMillions, formatMillions, formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import {
  buildValuationSeries,
  computeYAxisScale,
  type MarketHistoryEntryInput,
  pickTopAxisLabelIndices,
} from '@/lib/valuation-chart';

export interface PlayerValuationChartProps {
  readonly currentPriceMillions: number;
  readonly recentStats: readonly Pick<
    PlayerDetailMatchStatDto,
    'roundNumber' | 'fantasyPoints' | 'scheduledAt'
  >[];
  readonly marketHistory: readonly MarketHistoryEntryInput[];
}

const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 216;
const PAD_LEFT = 10;
const PAD_RIGHT = 64;
const PAD_TOP = 36;
const PAD_BOTTOM = 12;
const PLOT_WIDTH = VIEW_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = VIEW_HEIGHT - PAD_TOP - PAD_BOTTOM;
const PLOT_RIGHT = PAD_LEFT + PLOT_WIDTH;
const PLOT_BOTTOM = PAD_TOP + PLOT_HEIGHT;

export function PlayerValuationChart({
  currentPriceMillions,
  recentStats,
  marketHistory,
}: PlayerValuationChartProps) {
  const { f, t } = useI18n();
  const gradientUid = useId().replace(/:/g, '');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const series = useMemo(
    () =>
      buildValuationSeries({
        currentPriceMillions,
        recentStats,
        marketHistory,
        roundShortPrefix: t.common.roundShort,
        roundFullPrefix: t.playerUi.valuationChartRoundPrefix,
        startLabel: t.playerUi.valuationChartStart,
        currentLabel: t.playerUi.valuationChartNow,
        noChangeLabel: t.playerUi.valuationChartNoChange,
      }),
    [
      currentPriceMillions,
      marketHistory,
      recentStats,
      t.common.roundShort,
      t.playerUi.valuationChartNoChange,
      t.playerUi.valuationChartNow,
      t.playerUi.valuationChartRoundPrefix,
      t.playerUi.valuationChartStart,
    ],
  );

  const yScale = useMemo(
    () => computeYAxisScale(series.map((point) => point.priceMillions)),
    [series],
  );

  const topLabelIndices = useMemo(() => pickTopAxisLabelIndices(series.length, 6), [series.length]);

  const coordinates = useMemo(() => {
    if (series.length === 0) {
      return [];
    }
    const ySpan = Math.max(0.1, yScale.max - yScale.min);
    const divisor = Math.max(1, series.length - 1);
    return series.map((point, index) => {
      const x =
        series.length === 1 ? PAD_LEFT + PLOT_WIDTH / 2 : PAD_LEFT + (index / divisor) * PLOT_WIDTH;
      const ratio = (point.priceMillions - yScale.min) / ySpan;
      const clampedRatio = Math.min(1, Math.max(0, ratio));
      const y = PLOT_BOTTOM - clampedRatio * PLOT_HEIGHT;
      return { x, y, point };
    });
  }, [series, yScale.max, yScale.min]);

  const summary = useMemo(() => {
    if (series.length === 0) {
      return null;
    }
    const first = series[0];
    const last = series[series.length - 1];
    if (!first || !last) {
      return null;
    }
    const prices = series.map((p) => p.priceMillions);
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    const totalDelta = Math.round((last.priceMillions - first.priceMillions) * 100) / 100;
    const playedRounds = series.filter((p) => p.roundNumber !== null && p.roundNumber > 0).length;
    return { minPrice, maxPrice, totalDelta, playedRounds };
  }, [series]);

  if (series.length < 2 || !summary) {
    return (
      <div className="rounded-lg border border-border/80 bg-surface-deep/60 px-3 py-3 text-xs text-muted-foreground">
        {t.playerUi.valuationChartEmpty}
      </div>
    );
  }

  const activeIndex =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < coordinates.length
      ? hoveredIndex
      : coordinates.length - 1;
  const activeCoord = coordinates[activeIndex] ?? coordinates[coordinates.length - 1];

  const linePointsAttr = coordinates.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const firstCoord = coordinates[0];
  const lastCoord = coordinates[coordinates.length - 1];
  const areaPath =
    firstCoord && lastCoord
      ? [
          `M ${firstCoord.x.toFixed(1)} ${PLOT_BOTTOM.toFixed(1)}`,
          ...coordinates.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`),
          `L ${lastCoord.x.toFixed(1)} ${PLOT_BOTTOM.toFixed(1)}`,
          'Z',
        ].join(' ')
      : '';

  const updatePointerIndex = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0 || coordinates.length === 0) {
      return;
    }
    const svgX = ((clientX - rect.left) / rect.width) * VIEW_WIDTH;
    const clampedX = Math.min(PLOT_RIGHT, Math.max(PAD_LEFT, svgX));
    const ratio = (clampedX - PAD_LEFT) / PLOT_WIDTH;
    const nearest = Math.round(ratio * (coordinates.length - 1));
    setHoveredIndex(Math.min(coordinates.length - 1, Math.max(0, nearest)));
  };

  const handleMouseMove = (event: MouseEvent<SVGSVGElement>) => {
    updatePointerIndex(event.clientX, event.currentTarget.getBoundingClientRect());
  };

  const handleTouchMove = (event: TouchEvent<SVGSVGElement>) => {
    const touch = event.touches[0];
    if (!touch) {
      return;
    }
    updatePointerIndex(touch.clientX, event.currentTarget.getBoundingClientRect());
  };

  const gradientId = `dreamfive-valuation-area-${gradientUid}`;
  const ySpan = Math.max(0.1, yScale.max - yScale.min);

  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-surface-deep/75 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          {activeCoord ? (
            <>
              <Badge variant={hoveredIndex !== null ? 'primary' : 'outline'}>
                {activeCoord.point.fullLabel}
              </Badge>
              <span className="font-display text-base font-bold text-foreground tabular-nums">
                {formatMillions(activeCoord.point.priceMillions)}
              </span>
              <TrendDeltaBadge delta={activeCoord.point.deltaMillions} />
              {activeCoord.point.fantasyPoints !== null ? (
                <span className="rounded bg-secondary/70 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {formatStatNumber(activeCoord.point.fantasyPoints)} {t.common.dp}
                </span>
              ) : null}
            </>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
          {summary.playedRounds > 0 ? (
            <span>{f(t.playerUi.valuationChartRoundsCount, { count: summary.playedRounds })}</span>
          ) : null}
          <span>
            {t.playerUi.valuationChartMinLabel}{' '}
            <strong className="font-semibold text-foreground">
              {formatMillions(summary.minPrice)}
            </strong>
          </span>
          <span>
            {t.playerUi.valuationChartMaxLabel}{' '}
            <strong className="font-semibold text-foreground">
              {formatMillions(summary.maxPrice)}
            </strong>
          </span>
          <span
            className={cn(
              'font-semibold',
              summary.totalDelta > 0.04
                ? 'text-[var(--tone-success)]'
                : summary.totalDelta < -0.04
                  ? 'text-[var(--tone-danger)]'
                  : 'text-muted-foreground',
            )}
          >
            {formatDeltaMillions(summary.totalDelta)}
          </span>
        </div>
      </div>

      <div className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${String(VIEW_WIDTH)} ${String(VIEW_HEIGHT)}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={t.playerUi.valuationHistoryTitle}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => {
            setHoveredIndex(null);
          }}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.88" />
              <stop offset="68%" stopColor="var(--primary)" stopOpacity="0.68" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.42" />
            </linearGradient>
          </defs>

          {/* Etiquetas superiores de jornada + puntos guía sutiles (estilo referencia) */}
          {topLabelIndices.map((idx) => {
            const coord = coordinates[idx];
            if (!coord) {
              return null;
            }
            const isFirst = idx === 0;
            const isLast = idx === coordinates.length - 1;
            const anchor = isFirst ? 'start' : isLast ? 'end' : 'middle';
            return (
              <g key={`top-label-${coord.point.id}`}>
                <text
                  x={coord.x}
                  y={14}
                  textAnchor={anchor}
                  fill="var(--muted-foreground)"
                  fontSize="11"
                  fontWeight="500"
                  className="tabular-nums"
                >
                  {coord.point.label}
                </text>
                <circle
                  cx={coord.x}
                  cy={24}
                  r="1.25"
                  fill="var(--muted-foreground)"
                  fillOpacity="0.45"
                />
              </g>
            );
          })}

          {/* Rejilla horizontal y etiquetas de valoración alineadas a la derecha */}
          {yScale.ticks.map((tick) => {
            const ratio = (tick - yScale.min) / ySpan;
            const y = PLOT_BOTTOM - ratio * PLOT_HEIGHT;
            return (
              <g key={`y-tick-${String(tick)}`}>
                <line
                  x1={PAD_LEFT}
                  x2={PLOT_RIGHT}
                  y1={y}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                  strokeOpacity="0.9"
                />
                <text
                  x={VIEW_WIDTH - 2}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--muted-foreground)"
                  fontSize="11"
                  fontWeight="500"
                  className="tabular-nums"
                >
                  {formatMillions(tick)}
                </text>
              </g>
            );
          })}

          {/* Línea base inferior */}
          <line
            x1={PAD_LEFT}
            x2={PLOT_RIGHT}
            y1={PLOT_BOTTOM}
            y2={PLOT_BOTTOM}
            stroke="var(--border)"
            strokeWidth="1"
            strokeOpacity="0.85"
          />

          {/* Área rellena principal */}
          {areaPath ? <path d={areaPath} fill={`url(#${gradientId})`} /> : null}

          {/* Contorno superior nítido */}
          {linePointsAttr ? (
            <polyline
              points={linePointsAttr}
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}

          {/* Guía vertical y nodo activo en el punto inspeccionado */}
          {activeCoord ? (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={PAD_TOP - 4}
                y2={PLOT_BOTTOM}
                stroke="var(--foreground)"
                strokeOpacity={hoveredIndex !== null ? '0.35' : '0.16'}
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={hoveredIndex !== null ? '7.5' : '5.5'}
                fill="var(--primary)"
                fillOpacity="0.24"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r={hoveredIndex !== null ? '4' : '3.25'}
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth="2"
              />
            </g>
          ) : null}
        </svg>
      </div>

      {marketHistory.length > 0 ? (
        <div className="space-y-1 border-t border-border/60 pt-2">
          {marketHistory.slice(0, 3).map((entry, idx) => (
            <div
              key={`${entry.recordedAt}-${String(idx)}`}
              className="flex items-center justify-between rounded border border-border/60 bg-card/50 px-2.5 py-1 text-xs"
            >
              <span className="truncate text-muted-foreground">{entry.reason}</span>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-medium text-foreground tabular-nums">
                  {formatMillions(entry.priceMillions)}
                </span>
                <TrendDeltaBadge delta={entry.deltaMillions} />
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
