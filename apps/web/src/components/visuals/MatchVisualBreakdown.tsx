import type { MatchDetailDto } from '@dreamfive/shared';
import { Trophy } from 'lucide-react';

import { PositionBadge, TeamLogo } from '@/components/players/PlayerBadges';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';

export function MatchVisualBreakdown({
  detail,
  homeFirst,
  language,
  onInspectPlayer,
}: {
  readonly detail: MatchDetailDto;
  readonly homeFirst: boolean;
  readonly language: 'en' | 'es';
  readonly onInspectPlayer: (playerId: string) => void;
}) {
  const isEs = language === 'es';
  const homeStat = detail.teamStats.find((s) => s.leagueTeamId === detail.match.homeTeamId);
  const awayStat = detail.teamStats.find((s) => s.leagueTeamId === detail.match.awayTeamId);
  const leftTeamId = homeFirst ? detail.match.homeTeamId : detail.match.awayTeamId;
  const rightTeamId = homeFirst ? detail.match.awayTeamId : detail.match.homeTeamId;
  const leftCode = homeFirst ? detail.match.homeTeamCode : detail.match.awayTeamCode;
  const rightCode = homeFirst ? detail.match.awayTeamCode : detail.match.homeTeamCode;
  const leftName = homeFirst ? detail.match.homeTeamName : detail.match.awayTeamName;
  const rightName = homeFirst ? detail.match.awayTeamName : detail.match.homeTeamName;
  const leftStat = homeFirst ? homeStat : awayStat;
  const rightStat = homeFirst ? awayStat : homeStat;

  const statRows =
    leftStat && rightStat
      ? ([
          [isEs ? 'Puntos' : 'Points', leftStat.pts, rightStat.pts, false],
          [isEs ? 'Rebotes' : 'Rebounds', leftStat.reb, rightStat.reb, false],
          [isEs ? 'Asistencias' : 'Assists', leftStat.ast, rightStat.ast, false],
          [isEs ? 'Robos' : 'Steals', leftStat.stl, rightStat.stl, false],
          [isEs ? 'Tapones' : 'Blocks', leftStat.blk, rightStat.blk, false],
          [isEs ? 'Pérdidas' : 'Turnovers', leftStat.tov, rightStat.tov, true],
          [isEs ? 'Faltas' : 'Fouls', leftStat.pf, rightStat.pf, true],
        ] as const)
      : [];

  const leftTop = [...detail.playerStats]
    .filter((p) => p.leagueTeamId === leftTeamId)
    .sort((a, b) => b.fantasyPoints - a.fantasyPoints)
    .slice(0, 3);
  const rightTop = [...detail.playerStats]
    .filter((p) => p.leagueTeamId === rightTeamId)
    .sort((a, b) => b.fantasyPoints - a.fantasyPoints)
    .slice(0, 3);

  return (
    <div className="space-y-4">
      {statRows.length > 0 ? (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex w-full items-center justify-between gap-2 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-primary">
                <TeamLogo code={leftCode} name={leftName} size="sm" />
                {leftCode}
              </span>
              <CardTitle className="text-xs sm:text-sm">
                {isEs ? 'Comparativa de equipo' : 'Team Comparison'}
              </CardTitle>
              <span className="flex items-center gap-1.5 text-sky-400">
                {rightCode}
                <TeamLogo code={rightCode} name={rightName} size="sm" />
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {statRows.map(([label, leftVal, rightVal, lowerIsBetter]) => {
              const total = Math.max(1, leftVal + rightVal);
              const leftPct = Math.round((leftVal / total) * 100);
              const rightPct = 100 - leftPct;
              const leftWins = lowerIsBetter ? leftVal < rightVal : leftVal > rightVal;
              const rightWins = lowerIsBetter ? rightVal < leftVal : rightVal > leftVal;
              return (
                <div key={label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span
                      className={cn(
                        'font-mono',
                        leftWins ? 'font-bold text-primary' : 'text-muted-foreground',
                      )}
                    >
                      {leftVal}
                    </span>
                    <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {label}
                    </span>
                    <span
                      className={cn(
                        'font-mono',
                        rightWins ? 'font-bold text-sky-400' : 'text-muted-foreground',
                      )}
                    >
                      {rightVal}
                    </span>
                  </div>
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className={cn(
                        'h-full transition-all',
                        leftWins ? 'bg-primary' : 'bg-primary/45',
                      )}
                      style={{ width: `${String(leftPct)}%` }}
                    />
                    <div
                      className={cn(
                        'h-full border-l border-card transition-all',
                        rightWins ? 'bg-sky-400' : 'bg-sky-400/45',
                      )}
                      style={{ width: `${String(rightPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            { code: leftCode, name: leftName, list: leftTop },
            { code: rightCode, name: rightName, list: rightTop },
          ] as const
        ).map((side) => (
          <Card key={side.code}>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-xs sm:text-sm">
                <Trophy className="h-3.5 w-3.5 text-primary" />
                Top 3 DP · {side.code}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {side.list.map((ps, idx) => (
                <button
                  key={ps.playerInstanceId}
                  type="button"
                  onClick={() => {
                    onInspectPlayer(ps.playerInstanceId);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border/70 bg-surface-deep/75 px-2.5 py-2 text-left text-xs transition-colors hover:border-primary/50"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono text-[11px] font-bold text-muted-foreground">
                      #{idx + 1}
                    </span>
                    <PositionBadge position={ps.position} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">{ps.playerName}</p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">
                        {ps.pts}P · {ps.reb}R · {ps.ast}A · {ps.minutes}m
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 font-display text-sm font-bold text-primary tabular-nums">
                    {formatStatNumber(ps.fantasyPoints)} DP
                  </span>
                </button>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
