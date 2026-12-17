import { TrendingUp } from 'lucide-react';
import { useId } from 'react';

import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatStatNumber } from '@/lib/formatters';

export interface RoundSparkPoint {
  readonly roundNumber: number;
  readonly totalFp: number;
}

export function SparklineCard({
  points,
  avgFp,
  language,
}: {
  readonly points: readonly RoundSparkPoint[];
  readonly avgFp: number;
  readonly language: 'en' | 'es';
}) {
  const gradId = useId().replace(/:/g, '');
  const isEs = language === 'es';
  const ordered = [...points].sort((a, b) => a.roundNumber - b.roundNumber).slice(-12);
  const latest = ordered[ordered.length - 1];
  const deltaVsAvg = latest ? latest.totalFp - avgFp : 0;

  if (ordered.length === 0) {
    return (
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <TrendingUp className="h-4 w-4 text-primary" />
            {isEs ? 'Pulso de racha reciente' : 'Recent Scoring Form'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="py-6 text-center text-xs text-muted-foreground">
            {isEs ? 'Sin jornadas cerradas todavía.' : 'No completed rounds yet.'}
          </p>
        </CardContent>
      </Card>
    );
  }

  const w = 440;
  const h = 150;
  const padX = 28;
  const padY = 20;
  const values = [...ordered.map((p) => p.totalFp), avgFp];
  const minVal = Math.min(...values, 0);
  const maxVal = Math.max(...values, 10);
  const span = Math.max(1, maxVal - minVal);

  const mapX = (idx: number) =>
    ordered.length === 1 ? w / 2 : padX + (idx / (ordered.length - 1)) * (w - padX * 2);
  const mapY = (val: number) => h - padY - ((val - minVal) / span) * (h - padY * 2);

  const coords = ordered.map((pt, idx) => ({
    ...pt,
    x: mapX(idx),
    y: mapY(pt.totalFp),
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const areaPath =
    firstCoord && lastCoord
      ? `${linePath} L ${lastCoord.x.toFixed(1)} ${(h - padY).toFixed(1)} L ${firstCoord.x.toFixed(1)} ${(h - padY).toFixed(1)} Z`
      : '';
  const avgY = mapY(avgFp);

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <TrendingUp className="h-4 w-4 text-primary" />
            {isEs ? 'Pulso de racha reciente' : 'Recent Scoring Form'}
          </CardTitle>
          <div className="flex items-center gap-1.5">
            <Badge variant="outline">
              {isEs ? 'Media' : 'Avg'}: {formatStatNumber(avgFp)} DP
            </Badge>
            {latest ? (
              <Badge variant={deltaVsAvg >= 0 ? 'success' : 'danger'}>
                J{latest.roundNumber}: {formatStatNumber(latest.totalFp)} DP (
                {deltaVsAvg >= 0 ? '+' : ''}
                {formatStatNumber(deltaVsAvg)})
              </Badge>
            ) : null}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <svg
          viewBox={`0 0 ${String(w)} ${String(h)}`}
          className="h-36 w-full"
          role="img"
          aria-label={isEs ? 'Gráfico de puntos recientes' : 'Recent scoring sparkline'}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* Average reference line */}
          <line
            x1={padX}
            y1={avgY}
            x2={w - padX}
            y2={avgY}
            stroke="currentColor"
            className="text-muted-foreground/50"
            strokeWidth="1.2"
            strokeDasharray="4 4"
          />
          <text
            x={w - padX}
            y={Math.max(12, avgY - 4)}
            textAnchor="end"
            className="fill-muted-foreground font-mono text-[9px]"
          >
            {isEs ? 'Media' : 'Avg'} {formatStatNumber(avgFp)}
          </text>

          {areaPath ? <path d={areaPath} fill={`url(#${gradId})`} /> : null}
          <path
            d={linePath}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {coords.map((c) => {
            const aboveAvg = c.totalFp >= avgFp;
            return (
              <g key={c.roundNumber}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r="4"
                  className={
                    aboveAvg ? 'fill-emerald-400 stroke-card' : 'fill-amber-400 stroke-card'
                  }
                  strokeWidth="1.5"
                >
                  <title>
                    J{c.roundNumber}: {formatStatNumber(c.totalFp)} DP
                  </title>
                </circle>
                <text
                  x={c.x}
                  y={h - 4}
                  textAnchor="middle"
                  className="fill-muted-foreground font-mono text-[9px]"
                >
                  J{c.roundNumber}
                </text>
              </g>
            );
          })}
        </svg>
      </CardContent>
    </Card>
  );
}
