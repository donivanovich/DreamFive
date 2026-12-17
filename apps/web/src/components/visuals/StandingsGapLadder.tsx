import type { StandingEntryDto } from '@dreamfive/shared';

import { TeamLogo } from '@/components/players/PlayerBadges';
import { formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';

export function StandingsGapLadder({
  entries,
  language,
}: {
  readonly entries: readonly StandingEntryDto[];
  readonly language: 'en' | 'es';
}) {
  const isEs = language === 'es';
  if (entries.length === 0) return null;

  const maxFp = Math.max(1, ...entries.map((e) => e.fantasyPoints));

  return (
    <div className="rounded-lg border border-border bg-card p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">
          {isEs ? 'Escalera visual de clasificación' : 'Visual Standings Gap Ladder'}
        </span>
        <span className="inline-flex items-center gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-primary" />
            {isEs ? 'Total DP' : 'Total DP'}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            {isEs ? 'Última jornada' : 'Last round'}
          </span>
        </span>
      </div>

      <div className="space-y-1.5">
        {entries.map((entry, idx) => {
          const totalPct = Math.max(
            4,
            Math.round((Math.max(0, entry.fantasyPoints) / maxFp) * 100),
          );
          const lastRoundPct =
            entry.fantasyPoints > 0 && entry.lastRoundFp > 0
              ? Math.min(totalPct, Math.max(2, Math.round((entry.lastRoundFp / maxFp) * 100)))
              : 0;
          const basePct = Math.max(0, totalPct - lastRoundPct);
          const isCutline = entry.rank === 8 && idx < entries.length - 1;
          const inPlayoffs = entry.rank <= 8;

          return (
            <div key={entry.leagueTeamId}>
              <div
                className={cn(
                  'grid grid-cols-[26px_minmax(108px,0.9fr)_1fr_auto] items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs sm:grid-cols-[30px_minmax(160px,0.9fr)_1.4fr_auto]',
                  entry.isUserTeam
                    ? 'border-primary/50 bg-primary/10'
                    : 'border-border/60 bg-surface-deep/60',
                )}
              >
                <span
                  className={cn(
                    'font-display text-sm font-bold tabular-nums',
                    inPlayoffs ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  #{entry.rank}
                </span>

                <div className="flex min-w-0 items-center gap-1.5">
                  <TeamLogo code={entry.teamCode} name={entry.teamName} size="sm" />
                  <span className="truncate font-semibold text-foreground sm:hidden">
                    {entry.teamCode}
                  </span>
                  <span className="hidden truncate font-semibold text-foreground sm:inline">
                    {entry.teamName}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        'h-full transition-all',
                        inPlayoffs ? 'bg-primary' : 'bg-muted-foreground/60',
                      )}
                      style={{ width: `${String(basePct)}%` }}
                    />
                    {lastRoundPct > 0 ? (
                      <div
                        className="h-full bg-emerald-400 transition-all"
                        style={{ width: `${String(lastRoundPct)}%` }}
                      />
                    ) : null}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-[11px] font-bold text-foreground tabular-nums">
                    {formatStatNumber(entry.fantasyPoints)}
                  </span>
                  <div className="hidden items-center gap-0.5 md:flex">
                    {entry.lastFive.map((r, rIdx) => (
                      <span
                        key={rIdx}
                        className={cn(
                          'h-2 w-2 rounded-full',
                          r === 'W' ? 'bg-emerald-400' : 'bg-red-400',
                        )}
                        title={r}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {isCutline ? (
                <div className="my-2 flex items-center gap-2 text-[10px] font-bold tracking-wider text-primary uppercase">
                  <span className="h-px flex-1 bg-primary/55" />
                  <span>{isEs ? 'Corte Playoffs Top-8' : 'Top-8 Playoff Cutline'}</span>
                  <span className="h-px flex-1 bg-primary/55" />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
