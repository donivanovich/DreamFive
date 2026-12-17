import { ArrowDown, RefreshCw } from 'lucide-react';

import { PositionBadge } from '@/components/players/PlayerBadges';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { useI18n } from '@/hooks/use-i18n';
import { formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { Player, Position } from '@/types/fantasy';

const POSITIONS: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

export function LineupDepthLanes({
  roster,
  starters,
  backups,
  isLocked,
  onSelectStarter,
  onSelectBackup,
}: {
  readonly roster: readonly Player[];
  readonly starters: Record<Position, string>;
  readonly backups: Record<Position, string | null>;
  readonly isLocked: boolean;
  readonly onSelectStarter: (pos: Position, playerId: string) => void;
  readonly onSelectBackup: (pos: Position, playerId: string | null) => void;
}) {
  const { language, t } = useI18n();
  const isEs = language === 'es';
  const maxDp = Math.max(1, ...roster.map((p) => p.stats.fpPerGame));

  const statusDot = (status: Player['status']) =>
    status === 'Healthy'
      ? 'bg-emerald-400'
      : status === 'Questionable'
        ? 'bg-amber-400'
        : 'bg-red-500';

  return (
    <div
      data-testid="lineup-depth-lanes"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
    >
      {POSITIONS.map((pos) => {
        const candidates = roster
          .filter((p) => p.position === pos)
          .sort((a, b) => b.stats.fpPerGame - a.stats.fpPerGame);
        const starter = candidates.find((p) => p.id === starters[pos]);
        const backup = backups[pos] ? candidates.find((p) => p.id === backups[pos]) : undefined;
        const others = candidates.filter((p) => p.id !== starter?.id && p.id !== backup?.id);

        return (
          <Card key={pos} className="overflow-hidden border-border bg-card">
            <CardHeader className="border-b border-border/60 bg-surface-elevated/80 px-3 py-2.5">
              <div className="flex w-full items-center justify-between gap-2">
                <PositionBadge position={pos} />
                <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {t.positions[pos]}
                </span>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5 pt-3">
              {/* Starter node */}
              <div className="rounded-lg border border-primary/50 bg-primary/10 p-2.5 text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <Badge variant="primary" className="text-[9px]">
                    {isEs ? 'Titular' : 'Starter'}
                  </Badge>
                  {starter ? (
                    <span className="font-mono font-bold text-primary tabular-nums">
                      {formatStatNumber(starter.stats.fpPerGame)} DP
                    </span>
                  ) : null}
                </div>
                {starter ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn('h-2 w-2 shrink-0 rounded-full', statusDot(starter.status))}
                      />
                      <p className="truncate font-bold text-foreground">{starter.name}</p>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${String(Math.max(8, Math.round((starter.stats.fpPerGame / maxDp) * 100)))}%`,
                        }}
                      />
                    </div>
                  </>
                ) : (
                  <p className="text-muted-foreground">–</p>
                )}
              </div>

              <div className="flex items-center justify-center text-muted-foreground">
                <ArrowDown className="h-3.5 w-3.5" />
              </div>

              {/* Auto-sub backup node */}
              <div className="rounded-lg border border-sky-500/40 bg-sky-500/10 p-2.5 text-xs">
                <div className="mb-1 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-400 uppercase">
                    <RefreshCw className="h-3 w-3" />
                    {isEs ? 'Auto-sustituto' : 'Auto-sub'}
                  </span>
                  {backup ? (
                    <span className="font-mono font-semibold text-foreground tabular-nums">
                      {formatStatNumber(backup.stats.fpPerGame)} DP
                    </span>
                  ) : null}
                </div>
                {backup ? (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={cn('h-2 w-2 shrink-0 rounded-full', statusDot(backup.status))}
                      />
                      <p className="truncate font-semibold text-foreground">{backup.name}</p>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          onSelectStarter(pos, backup.id);
                        }}
                        className="cursor-pointer text-[10px] font-semibold text-primary hover:underline disabled:opacity-50"
                      >
                        {isEs ? 'Subir a titular' : 'Make starter'}
                      </button>
                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          onSelectBackup(pos, null);
                        }}
                        className="cursor-pointer text-[10px] text-muted-foreground hover:text-foreground disabled:opacity-50"
                      >
                        {isEs ? 'Quitar' : 'Clear'}
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    {isEs ? 'Sin respaldo asignado' : 'No backup assigned'}
                  </p>
                )}
              </div>

              {/* Remaining bench depth */}
              {others.length > 0 ? (
                <div className="space-y-1 border-t border-border/60 pt-2">
                  <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {isEs ? 'Banquillo' : 'Bench'} ({others.length})
                  </p>
                  {others.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-md border border-border/70 bg-surface-deep/70 px-2 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span
                            className={cn('h-2 w-2 shrink-0 rounded-full', statusDot(p.status))}
                          />
                          <span className="truncate font-medium text-foreground">{p.name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                          {formatStatNumber(p.stats.fpPerGame)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[10px]">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            onSelectStarter(pos, p.id);
                          }}
                          className="cursor-pointer font-semibold text-primary hover:underline disabled:opacity-50"
                        >
                          {isEs ? 'Titular' : 'Start'}
                        </button>
                        <span className="text-border">·</span>
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            onSelectBackup(pos, p.id);
                          }}
                          className="cursor-pointer text-sky-400 hover:underline disabled:opacity-50"
                        >
                          {isEs ? 'Auto-sub' : 'Backup'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
