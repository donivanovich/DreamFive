import { PositionBadge, TeamLogo } from '@/components/players/PlayerBadges';
import { formatDeltaMillions, formatMillions } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { Position } from '@/types/fantasy';

export interface MarketMovementPoint {
  readonly id: string;
  readonly playerId: string;
  readonly playerName: string;
  readonly position: Position;
  readonly teamCode: string;
  readonly priceMillions: number;
  readonly deltaMillions: number;
  readonly reason: string;
}

export function MarketMovementsChart({
  movements,
  language,
  onSelectPlayer,
}: {
  readonly movements: readonly MarketMovementPoint[];
  readonly language: 'en' | 'es';
  readonly onSelectPlayer: (playerId: string) => void;
}) {
  const isEs = language === 'es';
  if (movements.length === 0) {
    return null;
  }

  const maxAbs = Math.max(0.5, ...movements.map((m) => Math.abs(m.deltaMillions)));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
        <span className="text-[var(--tone-danger)]">← {isEs ? 'Bajadas' : 'Drops'}</span>
        <span>0M</span>
        <span className="text-[var(--tone-success)]">{isEs ? 'Subidas' : 'Rises'} →</span>
      </div>

      <div className="space-y-1.5">
        {movements.map((m) => {
          const isPositive = m.deltaMillions >= 0;
          const pct = Math.min(
            100,
            Math.max(6, Math.round((Math.abs(m.deltaMillions) / maxAbs) * 100)),
          );
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                onSelectPlayer(m.playerId);
              }}
              className="grid w-full cursor-pointer grid-cols-[minmax(130px,1.2fr)_1fr_minmax(76px,auto)] items-center gap-2 rounded-lg border border-border/70 bg-surface-deep/75 px-2.5 py-2 text-left text-xs transition-colors hover:border-primary/45 sm:grid-cols-[minmax(190px,1.15fr)_1.4fr_minmax(96px,auto)]"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <TeamLogo code={m.teamCode} name={m.teamCode} size="sm" />
                <PositionBadge position={m.position} />
                <span className="truncate font-semibold text-foreground">{m.playerName}</span>
              </div>

              {/* Diverging bar centered at 50% */}
              <div className="grid grid-cols-2 items-center gap-0.5">
                <div className="flex justify-end pr-0.5">
                  {!isPositive ? (
                    <div
                      className="h-3 rounded-l bg-red-500/80 transition-all"
                      style={{ width: `${String(pct)}%` }}
                    />
                  ) : null}
                </div>
                <div className="flex justify-start border-l border-border pl-0.5">
                  {isPositive ? (
                    <div
                      className="h-3 rounded-r bg-emerald-500/80 transition-all"
                      style={{ width: `${String(pct)}%` }}
                    />
                  ) : null}
                </div>
              </div>

              <div className="text-right font-mono text-[11px] tabular-nums">
                <span
                  className={cn(
                    'font-bold',
                    isPositive ? 'text-[var(--tone-success)]' : 'text-[var(--tone-danger)]',
                  )}
                >
                  {formatDeltaMillions(m.deltaMillions)}
                </span>
                <span className="ml-1.5 hidden text-muted-foreground sm:inline">
                  ({formatMillions(m.priceMillions)})
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
