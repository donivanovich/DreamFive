import { useState } from 'react';

import { PositionBadge } from '@/components/players/PlayerBadges';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatMillions, formatStatNumber } from '@/lib/formatters';
import type { Player, Position } from '@/types/fantasy';

const POS_FILL: Record<Position, string> = {
  PG: '#38bdf8',
  SG: '#34d399',
  SF: '#fbbf24',
  PF: '#a78bfa',
  C: '#fb7185',
};

export interface ScatterPlayerItem {
  readonly id: string;
  readonly name: string;
  readonly position: Position;
  readonly teamAbbr: string;
  readonly priceMillions: number;
  readonly seasonFantasyPoints: number;
  readonly overallRating: number;
}

export function PlayersScatterPlot({
  players,
  language,
  onSelectPlayer,
}: {
  readonly players: readonly ScatterPlayerItem[];
  readonly language: 'en' | 'es';
  readonly onSelectPlayer: (playerId: string) => void;
}) {
  const isEs = language === 'es';
  const [hovered, setHovered] = useState<ScatterPlayerItem | null>(null);

  if (players.length === 0) {
    return null;
  }

  const w = 680;
  const h = 360;
  const padL = 52;
  const padR = 24;
  const padT = 24;
  const padB = 40;

  const prices = players.map((p) => p.priceMillions);
  const fps = players.map((p) => p.seasonFantasyPoints);
  const minP = Math.max(0, Math.min(...prices) - 2);
  const maxP = Math.max(...prices, minP + 5) + 2;
  const minFp = Math.min(...fps, 0);
  const maxFp = Math.max(...fps, minFp + 10) + 5;

  const mapX = (price: number) =>
    padL + ((price - minP) / Math.max(1, maxP - minP)) * (w - padL - padR);
  const mapY = (fp: number) =>
    h - padB - ((fp - minFp) / Math.max(1, maxFp - minFp)) * (h - padT - padB);
  const midX = mapX((minP + maxP) / 2);
  const midY = mapY((minFp + maxFp) / 2);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-sm sm:text-base">
            {isEs
              ? 'Mapa Valor vs Producción (pulsa cualquier burbuja)'
              : 'Value vs Production Matrix (click any bubble)'}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {(['PG', 'SG', 'SF', 'PF', 'C'] as const).map((pos) => (
              <span key={pos} className="inline-flex items-center gap-1 text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: POS_FILL[pos] }}
                />
                {pos}
              </span>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative overflow-hidden rounded-lg border border-border bg-surface-deep/70 p-2">
          <svg
            viewBox={`0 0 ${String(w)} ${String(h)}`}
            className="h-auto w-full"
            role="img"
            aria-label={isEs ? 'Mapa precio frente a Dream Points' : 'Price vs Dream Points chart'}
          >
            {/* Quadrant guides */}
            <line
              x1={midX}
              y1={padT}
              x2={midX}
              y2={h - padB}
              stroke="currentColor"
              className="text-border/60"
              strokeDasharray="4 4"
            />
            <line
              x1={padL}
              y1={midY}
              x2={w - padR}
              y2={midY}
              stroke="currentColor"
              className="text-border/60"
              strokeDasharray="4 4"
            />

            {/* Quadrant callouts */}
            <text
              x={padL + 8}
              y={padT + 14}
              className="fill-emerald-400/80 text-[10px] font-bold tracking-wider uppercase"
            >
              {isEs ? '★ Chollos (alto DP / bajo precio)' : '★ Value Gems'}
            </text>
            <text
              x={w - padR - 8}
              y={padT + 14}
              textAnchor="end"
              className="fill-primary/80 text-[10px] font-bold tracking-wider uppercase"
            >
              {isEs ? 'Superestrellas' : 'Elite Stars'}
            </text>

            {/* Axes */}
            <line
              x1={padL}
              y1={padT}
              x2={padL}
              y2={h - padB}
              stroke="currentColor"
              className="text-border"
            />
            <line
              x1={padL}
              y1={h - padB}
              x2={w - padR}
              y2={h - padB}
              stroke="currentColor"
              className="text-border"
            />

            <text
              x={(padL + w - padR) / 2}
              y={h - 10}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px] font-semibold uppercase"
            >
              {isEs ? 'Precio de mercado (M)' : 'Market Price ($M)'}
            </text>
            <text
              x={14}
              y={(padT + h - padB) / 2}
              textAnchor="middle"
              transform={`rotate(-90 14 ${String((padT + h - padB) / 2)})`}
              className="fill-muted-foreground text-[10px] font-semibold uppercase"
            >
              Dream Points
            </text>

            {/* Bubbles */}
            {players.map((p) => {
              const cx = mapX(p.priceMillions);
              const cy = mapY(p.seasonFantasyPoints);
              const r = 4.5 + Math.max(0, Math.min(35, p.overallRating - 60)) * 0.22;
              const isHot = hovered?.id === p.id;
              return (
                <circle
                  key={p.id}
                  cx={cx}
                  cy={cy}
                  r={isHot ? r + 2.5 : r}
                  fill={POS_FILL[p.position]}
                  fillOpacity={isHot ? 0.95 : 0.72}
                  stroke={isHot ? '#ffffff' : 'var(--card)'}
                  strokeWidth={isHot ? 2 : 1}
                  className="cursor-pointer transition-all"
                  onMouseEnter={() => {
                    setHovered(p);
                  }}
                  onMouseLeave={() => {
                    setHovered((curr) => (curr?.id === p.id ? null : curr));
                  }}
                  onClick={() => {
                    onSelectPlayer(p.id);
                  }}
                >
                  <title>
                    {p.name} ({p.position} · {p.teamAbbr}) · OVR {p.overallRating} ·{' '}
                    {formatMillions(p.priceMillions)} · {formatStatNumber(p.seasonFantasyPoints)} DP
                  </title>
                </circle>
              );
            })}
          </svg>
        </div>

        <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-card px-3 py-1.5 text-xs">
          {hovered ? (
            <>
              <div className="flex items-center gap-2">
                <PositionBadge position={hovered.position} />
                <span className="font-semibold text-foreground">{hovered.name}</span>
                <span className="text-muted-foreground">({hovered.teamAbbr})</span>
              </div>
              <div className="flex items-center gap-3 font-mono tabular-nums">
                <span>OVR {hovered.overallRating}</span>
                <span className="text-primary">{formatMillions(hovered.priceMillions)}</span>
                <span className="font-bold text-foreground">
                  {formatStatNumber(hovered.seasonFantasyPoints)} DP
                </span>
              </div>
            </>
          ) : (
            <span className="text-muted-foreground">
              {isEs
                ? 'Pasa el cursor por una burbuja para ver detalles o haz clic para abrir su ficha. Tamaño = OVR.'
                : 'Hover any bubble for details or click to inspect player. Bubble size = OVR.'}
            </span>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export type { Player };
