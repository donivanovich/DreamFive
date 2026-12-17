import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { BarChart2, BarChart3, List, Trophy } from 'lucide-react';
import { useState } from 'react';

import { usePlayerContextMenu } from '@/components/players/player-context';
import { StandingsTable } from '@/components/rankings/StandingsTable';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { StandingsGapLadder } from '@/components/visuals/StandingsGapLadder';
import { usePersistedViewMode } from '@/components/visuals/use-persisted-view-mode';
import { ViewModeToggle } from '@/components/visuals/ViewModeToggle';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatStatNumber } from '@/lib/formatters';
import { rankingsApi, seasonsApi } from '@/services/dreamfive-api';
import { mapStandingDtoToUi } from '@/services/mappers';

export function RankingsPage() {
  const { activeLeague, preferences } = useDreamFiveState();
  const { getTriggerProps, inspectPlayer } = usePlayerContextMenu();
  const { language, t, f } = useI18n();
  const isEs = language === 'es';
  const leagueId = activeLeague?.id ?? null;
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [viewMode, setViewMode] = usePersistedViewMode('dreamfive.rankingsViewMode', 'table', [
    'visual',
    'table',
  ] as const);

  const seasonsQuery = useQuery({
    queryKey: ['league', leagueId, 'seasons'],
    queryFn: () => seasonsApi.list(leagueId ?? ''),
    enabled: leagueId !== null,
  });

  const rankingsQuery = useQuery({
    queryKey: ['league', leagueId, 'rankings', selectedSeasonId || 'active'],
    queryFn: () => rankingsApi.get(leagueId ?? '', selectedSeasonId || undefined),
    enabled: leagueId !== null,
  });

  if (!activeLeague) {
    return <NoActiveLeagueCard />;
  }

  const standings = (rankingsQuery.data?.standings ?? []).map(mapStandingDtoToUi);
  const recentScores = rankingsQuery.data?.recentUserScores ?? [];
  const seasons = seasonsQuery.data ?? [];
  const leaderFp = standings[0]?.fantasyPoints ?? 0;
  const eighthFp = standings[7]?.fantasyPoints ?? 0;
  const userStanding = standings.find((s) => s.isUserTeam);

  return (
    <div className="space-y-6">
      <PageHeader
        title={f(t.rankingsPage.title, { leagueName: activeLeague.name })}
        description={
          rankingsQuery.data
            ? f(t.rankingsPage.description, {
                seasonName: rankingsQuery.data.seasonName,
                round: rankingsQuery.data.currentRoundNumber,
              })
            : t.rankingsPage.fallbackDesc
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ViewModeToggle
              value={viewMode}
              onChange={setViewMode}
              ariaLabel={isEs ? 'Vista de clasificación' : 'Standings view'}
              options={[
                {
                  value: 'visual',
                  label: isEs ? 'Escalera' : 'Ladder',
                  icon: BarChart2,
                },
                {
                  value: 'table',
                  label: isEs ? 'Tabla' : 'Table',
                  icon: List,
                },
              ]}
            />
            {seasons.length > 1 ? (
              <select
                aria-label={isEs ? 'Temporada' : 'Season'}
                value={selectedSeasonId}
                onChange={(e) => {
                  setSelectedSeasonId(e.target.value);
                }}
                className="h-9 rounded-md border border-border bg-surface-deep px-3 text-xs font-medium text-foreground"
              >
                <option value="">{isEs ? 'Temporada activa' : 'Active season'}</option>
                {seasons.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : null}
            <Link to="/analytics">
              <Button size="sm" variant="outline">
                <BarChart3 className="h-3.5 w-3.5" />
                {isEs ? 'Playoffs y Palmarés' : 'Playoffs & Archive'}
              </Button>
            </Link>
          </div>
        }
      />

      {rankingsQuery.isError ? (
        <ErrorFallbackCard
          title={t.rankingsPage.loadError}
          description={
            rankingsQuery.error instanceof Error
              ? rankingsQuery.error.message
              : t.common.loadErrorDesc
          }
        />
      ) : rankingsQuery.isLoading ? (
        <LoadingSkeletonCard />
      ) : (
        <div className="space-y-4">
          {userStanding && standings.length >= 8 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={userStanding.rank <= 8 ? 'success' : 'warning'}>
                  {userStanding.rank <= 8
                    ? isEs
                      ? `En zona Playoffs (#${String(userStanding.rank)})`
                      : `In Playoff Zone (#${String(userStanding.rank)})`
                    : isEs
                      ? `Fuera de Playoffs (#${String(userStanding.rank)})`
                      : `Outside Playoffs (#${String(userStanding.rank)})`}
                </Badge>
                <span className="text-muted-foreground tabular-nums">
                  {userStanding.rank === 1
                    ? isEs
                      ? 'Líder de la liga'
                      : 'League leader'
                    : isEs
                      ? `A ${formatStatNumber(Math.max(0, leaderFp - userStanding.fantasyPoints))} DP del #1`
                      : `${formatStatNumber(Math.max(0, leaderFp - userStanding.fantasyPoints))} DP behind #1`}
                </span>
              </div>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {userStanding.rank <= 8
                  ? isEs
                    ? `Margen sobre #8: +${formatStatNumber(Math.max(0, userStanding.fantasyPoints - eighthFp))} DP`
                    : `Cushion over #8: +${formatStatNumber(Math.max(0, userStanding.fantasyPoints - eighthFp))} DP`
                  : isEs
                    ? `Distancia al corte #8: -${formatStatNumber(Math.max(0, eighthFp - userStanding.fantasyPoints))} DP`
                    : `Behind #8 cutline: -${formatStatNumber(Math.max(0, eighthFp - userStanding.fantasyPoints))} DP`}
              </span>
            </div>
          ) : null}

          <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
            {viewMode === 'visual' ? (
              <StandingsGapLadder
                entries={rankingsQuery.data?.standings ?? []}
                language={language}
              />
            ) : (
              <StandingsTable
                entries={standings}
                compact={preferences.compactTables}
                showPlayoffCutline
              />
            )}

            <Card className="h-fit">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-primary" />
                  {t.rankingsPage.roundBreakdownTitle}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {recentScores.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t.rankingsPage.noClosedRounds}</p>
                ) : (
                  recentScores.map((round) => (
                    <div
                      key={round.roundNumber}
                      className="space-y-2 rounded-lg border border-border bg-surface-deep/75 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <Badge variant="outline">
                          {t.common.roundLabel} {round.roundNumber}
                        </Badge>
                        <span className="font-display text-base font-bold text-primary tabular-nums">
                          {formatStatNumber(round.totalFp)} {t.common.dp}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-1 text-center sm:gap-2">
                        {(['PG', 'SG', 'SF', 'PF', 'C'] as const).map((pos) => {
                          const slot = round.breakdownJson[pos];
                          const playerId = slot?.playerId ?? null;
                          return (
                            <div
                              key={pos}
                              {...(playerId
                                ? getTriggerProps({
                                    id: playerId,
                                    name: slot?.playerName ?? pos,
                                    position: pos,
                                    teamId: activeLeague.userTeamId,
                                    teamCode: activeLeague.userTeamCode,
                                  })
                                : {})}
                              onClick={() => {
                                if (playerId) {
                                  inspectPlayer(playerId);
                                }
                              }}
                              className={
                                playerId
                                  ? 'min-w-0 cursor-pointer rounded border border-border/70 bg-card/70 px-1 py-1 transition-colors hover:border-primary/45 sm:py-1.5'
                                  : 'min-w-0 rounded border border-border/70 bg-card/70 px-1 py-1 sm:py-1.5'
                              }
                            >
                              <p className="text-[10px] font-bold text-primary">{pos}</p>
                              <p className="truncate text-[10px] text-muted-foreground">
                                {slot?.playerName?.split(' ').at(-1) ?? '-'}
                              </p>
                              <p className="font-semibold text-foreground tabular-nums">
                                {formatStatNumber(slot?.fp ?? 0)}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
