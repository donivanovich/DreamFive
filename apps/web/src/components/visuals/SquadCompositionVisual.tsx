import type { PlayerInstanceDto, Position } from '@dreamfive/shared';

import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatMillions } from '@/lib/formatters';

const POS_LIST: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];
const POS_COLORS: Record<Position, string> = {
  PG: '#38bdf8',
  SG: '#34d399',
  SF: '#fbbf24',
  PF: '#a78bfa',
  C: '#fb7185',
};

export function SquadCompositionVisual({
  roster,
  language,
  onSelectPlayer,
}: {
  readonly roster: readonly PlayerInstanceDto[];
  readonly language: 'en' | 'es';
  readonly onSelectPlayer: (playerId: string) => void;
}) {
  const isEs = language === 'es';
  const totalValue = Math.max(
    0.1,
    roster.reduce((sum, p) => sum + p.priceMillions, 0),
  );

  // Donut segments by positional spend
  const r = 58;
  const circumference = 2 * Math.PI * r;
  const posStats = POS_LIST.map((pos) => {
    const group = roster.filter((p) => p.position === pos);
    const spend = group.reduce((s, p) => s + p.priceMillions, 0);
    return {
      pos,
      count: group.length,
      spend,
      pct: (spend / totalValue) * 100,
    };
  });

  const segments = posStats.map((item, idx) => {
    const prevPct = posStats.slice(0, idx).reduce((sum, prev) => sum + prev.pct, 0);
    const dashLen = (item.pct / 100) * circumference;
    const offset = -((prevPct / 100) * circumference);
    return { ...item, dashLen, offset };
  });

  // Age brackets
  const ageBuckets = [
    {
      label: isEs ? 'Promesas (≤23)' : 'Prospects (≤23)',
      players: roster.filter((p) => p.age <= 23),
      barClass: 'bg-sky-400',
    },
    {
      label: isEs ? 'Plenitud (24–29)' : 'Prime (24–29)',
      players: roster.filter((p) => p.age >= 24 && p.age <= 29),
      barClass: 'bg-emerald-400',
    },
    {
      label: isEs ? 'Veteranos (30–34)' : 'Veterans (30–34)',
      players: roster.filter((p) => p.age >= 30 && p.age <= 34),
      barClass: 'bg-amber-400',
    },
    {
      label: isEs ? 'Cerca retiro (35+)' : 'Late Career (35+)',
      players: roster.filter((p) => p.age >= 35),
      barClass: 'bg-rose-400',
    },
  ];
  const maxAgeBucket = Math.max(1, ...ageBuckets.map((b) => b.players.length));

  const healthyCount = roster.filter((p) => p.status === 'HEALTHY').length;
  const questionableCount = roster.filter((p) => p.status === 'QUESTIONABLE').length;
  const unavailableCount = roster.filter(
    (p) => p.status === 'INJURED' || p.status === 'SUSPENDED',
  ).length;

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {/* 1) Positional spend Donut */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {isEs ? 'Inversión por posición' : 'Positional Value Share'}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4 sm:flex-row">
          <svg viewBox="0 0 156 156" className="h-36 w-36 shrink-0" role="img" aria-label="Donut">
            <circle
              cx="78"
              cy="78"
              r={r}
              fill="none"
              stroke="currentColor"
              className="text-secondary"
              strokeWidth="16"
            />
            {segments.map((seg) => (
              <circle
                key={seg.pos}
                cx="78"
                cy="78"
                r={r}
                fill="none"
                stroke={POS_COLORS[seg.pos]}
                strokeWidth="16"
                strokeDasharray={`${seg.dashLen.toFixed(2)} ${circumference.toFixed(2)}`}
                strokeDashoffset={seg.offset.toFixed(2)}
                transform="rotate(-90 78 78)"
              />
            ))}
            <text
              x="78"
              y="74"
              textAnchor="middle"
              className="fill-foreground font-display text-base font-bold"
            >
              {formatMillions(totalValue)}
            </text>
            <text
              x="78"
              y="91"
              textAnchor="middle"
              className="fill-muted-foreground text-[10px] uppercase"
            >
              {isEs ? 'Plantilla' : 'Squad'}
            </text>
          </svg>
          <div className="w-full space-y-1.5 text-xs">
            {posStats.map((item) => (
              <div key={item.pos} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: POS_COLORS[item.pos] }}
                  />
                  <span className="font-semibold text-foreground">{item.pos}</span>
                  <span className="text-muted-foreground">({item.count})</span>
                </span>
                <span className="font-mono text-muted-foreground tabular-nums">
                  {formatMillions(item.spend)} · {Math.round(item.pct)}%
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* 2) Age profile histogram */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">
            {isEs ? 'Perfil de edad del equipo' : 'Squad Age Curve'}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {ageBuckets.map((bucket) => {
            const pct = Math.round((bucket.players.length / maxAgeBucket) * 100);
            return (
              <div key={bucket.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{bucket.label}</span>
                  <span className="font-mono font-bold text-foreground tabular-nums">
                    {bucket.players.length}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className={`h-full rounded-full transition-all ${bucket.barClass}`}
                    style={{
                      width: `${String(Math.max(bucket.players.length > 0 ? 10 : 0, pct))}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* 3) Health & top OVR roster chips */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex w-full items-center justify-between gap-2">
            <CardTitle className="text-sm">
              {isEs ? 'Mapa de salud y OVR' : 'Health & OVR Pulse'}
            </CardTitle>
            <div className="flex items-center gap-1 text-[10px]">
              <Badge variant="success">{healthyCount}</Badge>
              {questionableCount > 0 ? <Badge variant="warning">{questionableCount}</Badge> : null}
              {unavailableCount > 0 ? <Badge variant="danger">{unavailableCount}</Badge> : null}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-1.5">
            {[...roster]
              .sort((a, b) => b.overallRating - a.overallRating)
              .slice(0, 10)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectPlayer(p.id);
                  }}
                  className="flex cursor-pointer items-center justify-between gap-1.5 rounded-md border border-border/70 bg-surface-deep/70 px-2 py-1.5 text-left text-[11px] hover:border-primary/50"
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          p.status === 'HEALTHY'
                            ? '#34d399'
                            : p.status === 'QUESTIONABLE'
                              ? '#fbbf24'
                              : '#ef4444',
                      }}
                    />
                    <span className="truncate font-medium text-foreground">{p.name}</span>
                  </span>
                  <span className="shrink-0 font-mono font-bold text-primary tabular-nums">
                    {p.overallRating}
                  </span>
                </button>
              ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
