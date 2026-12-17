import { useQuery } from '@tanstack/react-query';
import type { PlayoffBracketMatchDto } from '@dreamfive/shared';
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  Crown,
  GitBranch,
  GitCompareArrows,
  HeartPulse,
  Hexagon,
  LayoutGrid,
  List,
  Shield,
  Trophy,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { PlayerDetailModal } from '@/components/players/PlayerDetailModal';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { AttributeRadarChart } from '@/components/visuals/AttributeRadarChart';
import { PlayoffBracketTree } from '@/components/visuals/PlayoffBracketTree';
import { usePersistedViewMode } from '@/components/visuals/use-persisted-view-mode';
import { ViewModeToggle } from '@/components/visuals/ViewModeToggle';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { playersApi, seasonsApi, statisticsApi } from '@/services/dreamfive-api';

type AnalyticsTab = 'analytics' | 'playoffs' | 'archive';

function BracketMatchCard({
  match,
  language,
}: {
  readonly match: PlayoffBracketMatchDto;
  readonly language: 'en' | 'es';
}) {
  const homeWon = match.winnerTeamId === match.homeTeamId;
  const awayWon = match.winnerTeamId === match.awayTeamId;
  return (
    <div className="rounded-lg border border-border bg-secondary/20 p-3 text-xs">
      <div className="mb-1.5 flex items-center justify-between text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
        <span>
          {language === 'es'
            ? `Ronda ${String(match.roundNumber)}`
            : `Round ${String(match.roundNumber)}`}
        </span>
        <Badge variant={match.status === 'FINAL' ? 'success' : 'outline'}>
          {match.status === 'FINAL'
            ? language === 'es'
              ? 'Final'
              : 'Final'
            : language === 'es'
              ? 'Programado'
              : 'Scheduled'}
        </Badge>
      </div>
      <div
        className={cn(
          'flex items-center justify-between rounded px-2 py-1',
          homeWon ? 'bg-primary/15 font-bold text-foreground' : 'text-foreground',
        )}
      >
        <span className="truncate">
          {match.homeSeed ? `#${String(match.homeSeed)} ` : ''}
          {match.homeTeamCode} · {match.homeTeamName}
        </span>
        <span className="ml-2 font-mono tabular-nums">{match.homeScore ?? '–'}</span>
      </div>
      <div
        className={cn(
          'mt-1 flex items-center justify-between rounded px-2 py-1',
          awayWon ? 'bg-primary/15 font-bold text-foreground' : 'text-foreground',
        )}
      >
        <span className="truncate">
          {match.awaySeed ? `#${String(match.awaySeed)} ` : ''}
          {match.awayTeamCode} · {match.awayTeamName}
        </span>
        <span className="ml-2 font-mono tabular-nums">{match.awayScore ?? '–'}</span>
      </div>
    </div>
  );
}

export function AnalyticsPage() {
  const { activeLeague } = useDreamFiveState();
  const { language } = useI18n();
  const leagueId = activeLeague?.id;

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('analytics');
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [compareSearch, setCompareSearch] = useState<string>('');
  const [compareLeftId, setCompareLeftId] = useState<string>('');
  const [compareRightId, setCompareRightId] = useState<string>('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [compareView, setCompareView] = usePersistedViewMode<'radar' | 'table'>(
    'dreamfive.compareViewMode',
    'radar',
    ['radar', 'table'],
  );
  const [playoffsView, setPlayoffsView] = usePersistedViewMode<'tree' | 'cards'>(
    'dreamfive.playoffsViewMode',
    'tree',
    ['tree', 'cards'],
  );

  const seasonsQuery = useQuery({
    queryKey: ['league', leagueId, 'seasons'],
    queryFn: () => seasonsApi.list(leagueId ?? ''),
    enabled: Boolean(leagueId),
  });

  const statsQuery = useQuery({
    queryKey: ['league', leagueId, 'statistics', selectedSeasonId || 'active'],
    queryFn: () => statisticsApi.get(leagueId ?? '', selectedSeasonId || undefined),
    enabled: Boolean(leagueId),
  });

  const playoffsQuery = useQuery({
    queryKey: ['league', leagueId, 'playoffs', selectedSeasonId || 'active'],
    queryFn: () => seasonsApi.playoffs(leagueId ?? '', selectedSeasonId || undefined),
    enabled: Boolean(leagueId),
  });

  const archiveQuery = useQuery({
    queryKey: ['league', leagueId, 'archive'],
    queryFn: () => seasonsApi.archive(leagueId ?? ''),
    enabled: Boolean(leagueId),
  });

  const allPlayersQuery = useQuery({
    queryKey: ['league', leagueId, 'players-compare-pool'],
    queryFn: () => playersApi.list(leagueId ?? '', { sortBy: 'fp', sortDir: 'desc', limit: 120 }),
    enabled: Boolean(leagueId) && activeTab === 'analytics',
  });

  const comparePool = useMemo(() => {
    const items = allPlayersQuery.data?.items ?? [];
    const q = compareSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (p) => p.name.toLowerCase().includes(q) || p.teamCode.toLowerCase().includes(q),
    );
  }, [allPlayersQuery.data, compareSearch]);
  const leftPlayer = useMemo(
    () => comparePool.find((p) => p.id === compareLeftId) ?? comparePool[0] ?? null,
    [compareLeftId, comparePool],
  );
  const rightPlayer = useMemo(
    () => comparePool.find((p) => p.id === compareRightId) ?? comparePool[1] ?? null,
    [comparePool, compareRightId],
  );

  if (!activeLeague || !leagueId) {
    return <NoActiveLeagueCard />;
  }

  const isEs = language === 'es';
  const analytics = statsQuery.data?.analytics;
  const playoffs = playoffsQuery.data;
  const archive = archiveQuery.data;
  const seasons = seasonsQuery.data ?? [];

  const maxTrendFp = Math.max(1, ...(analytics?.userTeamRoundTrend.map((r) => r.totalFp) ?? [1]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEs ? 'Estadísticas, Playoffs y Palmarés' : 'Analytics, Playoffs & Archive'}
        description={
          isEs
            ? `Líderes, comparador 1 vs 1, cuadro de playoffs y récords históricos de ${activeLeague.name}.`
            : `League leaders, 1v1 comparator, playoff bracket, and franchise records for ${activeLeague.name}.`
        }
        actions={
          seasons.length > 1 ? (
            <select
              aria-label={isEs ? 'Temporada' : 'Season'}
              value={selectedSeasonId}
              onChange={(e) => {
                setSelectedSeasonId(e.target.value);
              }}
              className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground"
            >
              <option value="">{isEs ? 'Temporada activa' : 'Active season'}</option>
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            {
              id: 'analytics',
              label: isEs ? 'Analítica y líderes' : 'Analytics & Leaders',
              icon: BarChart3,
            },
            {
              id: 'playoffs',
              label: isEs ? 'Playoffs' : 'Playoffs',
              icon: Trophy,
            },
            {
              id: 'archive',
              label: isEs ? 'Premios y palmarés' : 'Awards & Records',
              icon: Crown,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
              }}
              className={cn(
                'inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors sm:text-sm',
                active
                  ? 'border-primary/40 bg-primary/15 text-primary'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'analytics' ? (
        statsQuery.isLoading ? (
          <LoadingSkeletonCard />
        ) : statsQuery.error || !analytics ? (
          <ErrorFallbackCard
            title={isEs ? 'Error al cargar analítica' : 'Could not load analytics'}
            onRetry={() => {
              void statsQuery.refetch();
            }}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="flex-col items-start gap-1">
                  <CardTitle>{isEs ? 'Aportación por posición' : 'Positional DP Share'}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {isEs
                      ? 'Reparto de Dream Points generados por tus 5 puestos titulares.'
                      : 'Dream Points contribution across your 5 starting positions.'}
                  </p>
                </CardHeader>
                <CardContent className="space-y-3">
                  {analytics.userPositionalContribution.map((row) => (
                    <div key={row.position} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">{row.position}</span>
                        <span className="font-mono text-muted-foreground tabular-nums">
                          {row.totalFp.toFixed(1)} DP ({row.sharePercent.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary transition-all"
                          style={{ width: `${String(Math.min(100, row.sharePercent))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-col items-start gap-1">
                  <CardTitle>
                    {isEs ? 'Tendencia por jornada (tu equipo)' : 'Round Scoring Trend'}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {isEs
                      ? `Plan táctico activo: ${analytics.tacticalPlan}`
                      : `Active tactical plan: ${analytics.tacticalPlan}`}
                  </p>
                </CardHeader>
                <CardContent>
                  {analytics.userTeamRoundTrend.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      {isEs ? 'Sin jornadas disputadas todavía.' : 'No completed rounds yet.'}
                    </p>
                  ) : (
                    <div className="flex h-40 items-end gap-1.5 overflow-x-auto pt-4 pb-1">
                      {analytics.userTeamRoundTrend.slice(-20).map((point) => {
                        const pct = Math.max(
                          8,
                          Math.round((Math.max(0, point.totalFp) / maxTrendFp) * 100),
                        );
                        return (
                          <div
                            key={point.roundNumber}
                            className="flex min-w-[20px] flex-1 flex-col items-center gap-1"
                            title={`J${String(point.roundNumber)}: ${String(point.totalFp)} DP`}
                          >
                            <span className="text-[9px] text-muted-foreground tabular-nums">
                              {Math.round(point.totalFp)}
                            </span>
                            <div
                              className="w-full rounded-t bg-primary/80"
                              style={{ height: `${String(pct)}%` }}
                            />
                            <span className="text-[9px] text-muted-foreground">
                              J{point.roundNumber}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <CardTitle className="flex items-center gap-2">
                    <GitCompareArrows className="h-4 w-4 text-primary" />
                    {isEs ? 'Comparador 1 vs 1 de jugadores' : '1v1 Player Comparator'}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {isEs
                      ? 'Compara atributos, precio y rendimiento de dos jugadores de la liga.'
                      : 'Compare attributes, price, and production for any two league players.'}
                  </p>
                </div>
                <ViewModeToggle
                  ariaLabel={isEs ? 'Vista del comparador' : 'Comparator view mode'}
                  value={compareView}
                  onChange={setCompareView}
                  options={[
                    {
                      value: 'radar',
                      label: isEs ? 'Radar 1v1' : '1v1 Radar',
                      icon: Hexagon,
                      testId: 'compare-view-radar',
                    },
                    {
                      value: 'table',
                      label: isEs ? 'Tabla' : 'Table',
                      icon: List,
                      testId: 'compare-view-table',
                    },
                  ]}
                />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={compareSearch}
                    onChange={(e) => {
                      setCompareSearch(e.target.value);
                    }}
                    placeholder={
                      isEs
                        ? 'Filtrar jugadores o equipo (ej. LAR)...'
                        : 'Filter players or team code...'
                    }
                    className="h-9 min-w-[200px] flex-1 rounded-md border border-border bg-secondary/40 px-3 text-xs text-foreground focus:border-primary focus:outline-none"
                  />
                  {leftPlayer && rightPlayer ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCompareLeftId(rightPlayer.id);
                        setCompareRightId(leftPlayer.id);
                      }}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground hover:border-primary/45 hover:text-primary"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      {isEs ? 'Intercambiar' : 'Swap'}
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select
                    aria-label={isEs ? 'Jugador A' : 'Player A'}
                    value={leftPlayer?.id ?? ''}
                    onChange={(e) => {
                      setCompareLeftId(e.target.value);
                    }}
                    className="min-h-[40px] rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                  >
                    {comparePool.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position} · {p.teamCode})
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={isEs ? 'Jugador B' : 'Player B'}
                    value={rightPlayer?.id ?? ''}
                    onChange={(e) => {
                      setCompareRightId(e.target.value);
                    }}
                    className="min-h-[40px] rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground"
                  >
                    {comparePool.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.position} · {p.teamCode})
                      </option>
                    ))}
                  </select>
                </div>

                {leftPlayer && rightPlayer ? (
                  compareView === 'radar' ? (
                    <div className="grid items-center gap-4 md:grid-cols-[minmax(0,300px)_1fr]">
                      <div className="rounded-lg border border-border/70 bg-surface-deep/40 p-3">
                        <AttributeRadarChart
                          language={language}
                          series={[
                            {
                              name: `${leftPlayer.name} (${leftPlayer.teamCode})`,
                              values: {
                                offense: leftPlayer.offense,
                                defense: leftPlayer.defense,
                                playmaking: leftPlayer.playmaking,
                                rebounding: leftPlayer.rebounding,
                                athleticism: leftPlayer.athleticism,
                                iq: leftPlayer.iq,
                              },
                              strokeClass: 'text-primary',
                              fillClass: 'fill-primary/25',
                              dotClass: 'fill-primary',
                            },
                            {
                              name: `${rightPlayer.name} (${rightPlayer.teamCode})`,
                              values: {
                                offense: rightPlayer.offense,
                                defense: rightPlayer.defense,
                                playmaking: rightPlayer.playmaking,
                                rebounding: rightPlayer.rebounding,
                                athleticism: rightPlayer.athleticism,
                                iq: rightPlayer.iq,
                              },
                              strokeClass: 'text-sky-400',
                              fillClass: 'fill-sky-400/20',
                              dotClass: 'fill-sky-400',
                            },
                          ]}
                        />
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-primary">
                            {leftPlayer.name} ({leftPlayer.position} ·{' '}
                            {formatMillions(leftPlayer.priceMillions)})
                          </span>
                          <span className="font-semibold text-sky-400">
                            {rightPlayer.name} ({rightPlayer.position} ·{' '}
                            {formatMillions(rightPlayer.priceMillions)})
                          </span>
                        </div>
                        {(
                          [
                            ['OVR', leftPlayer.overallRating, rightPlayer.overallRating],
                            ['DP', leftPlayer.seasonFantasyPoints, rightPlayer.seasonFantasyPoints],
                            ['PTS', leftPlayer.seasonPtsAvg, rightPlayer.seasonPtsAvg],
                            ['REB', leftPlayer.seasonRebAvg, rightPlayer.seasonRebAvg],
                            ['AST', leftPlayer.seasonAstAvg, rightPlayer.seasonAstAvg],
                            [
                              isEs ? 'Valor ($M)' : 'Value ($M)',
                              leftPlayer.priceMillions,
                              rightPlayer.priceMillions,
                            ],
                          ] as const
                        ).map(([label, a, b]) => {
                          const total = Math.max(0.01, Math.max(0, a) + Math.max(0, b));
                          const leftPct = Math.round((Math.max(0, a) / total) * 100);
                          const rightPct = 100 - leftPct;
                          return (
                            <div
                              key={label}
                              className="space-y-1 rounded-md border border-border/60 bg-secondary/20 px-3 py-2 text-xs"
                            >
                              <div className="grid grid-cols-3 items-center">
                                <span
                                  className={cn(
                                    'font-mono tabular-nums',
                                    a > b ? 'font-bold text-primary' : 'text-foreground',
                                  )}
                                >
                                  {a}
                                </span>
                                <span className="text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                  {label}
                                </span>
                                <span
                                  className={cn(
                                    'text-right font-mono tabular-nums',
                                    b > a ? 'font-bold text-sky-400' : 'text-foreground',
                                  )}
                                >
                                  {b}
                                </span>
                              </div>
                              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-surface-deep">
                                <div
                                  className="h-full bg-primary transition-all"
                                  style={{ width: `${String(leftPct)}%` }}
                                />
                                <div
                                  className="h-full bg-sky-400 transition-all"
                                  style={{ width: `${String(rightPct)}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {(
                        [
                          ['OVR', leftPlayer.overallRating, rightPlayer.overallRating],
                          ['DP', leftPlayer.seasonFantasyPoints, rightPlayer.seasonFantasyPoints],
                          ['PTS', leftPlayer.seasonPtsAvg, rightPlayer.seasonPtsAvg],
                          ['REB', leftPlayer.seasonRebAvg, rightPlayer.seasonRebAvg],
                          ['AST', leftPlayer.seasonAstAvg, rightPlayer.seasonAstAvg],
                          [isEs ? 'Ataque' : 'Offense', leftPlayer.offense, rightPlayer.offense],
                          [isEs ? 'Defensa' : 'Defense', leftPlayer.defense, rightPlayer.defense],
                          [
                            isEs ? 'Visión' : 'Playmaking',
                            leftPlayer.playmaking,
                            rightPlayer.playmaking,
                          ],
                          [
                            isEs ? 'Rebote' : 'Rebounding',
                            leftPlayer.rebounding,
                            rightPlayer.rebounding,
                          ],
                          [
                            isEs ? 'Físico' : 'Athleticism',
                            leftPlayer.athleticism,
                            rightPlayer.athleticism,
                          ],
                          ['IQ', leftPlayer.iq, rightPlayer.iq],
                        ] as const
                      ).map(([label, a, b]) => (
                        <div
                          key={label}
                          className="grid grid-cols-3 items-center rounded-md border border-border/60 bg-secondary/20 px-3 py-1.5 text-xs"
                        >
                          <span
                            className={cn(
                              'font-mono tabular-nums',
                              a > b ? 'font-bold text-primary' : 'text-foreground',
                            )}
                          >
                            {a}
                          </span>
                          <span className="text-center font-semibold text-muted-foreground">
                            {label}
                          </span>
                          <span
                            className={cn(
                              'text-right font-mono tabular-nums',
                              b > a ? 'font-bold text-primary' : 'text-foreground',
                            )}
                          >
                            {b}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                ) : null}
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <Card>
                <CardHeader>
                  <CardTitle>{isEs ? 'Líderes en Dream Points' : 'Dream Points Leaders'}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {analytics.leadersByFp.slice(0, 8).map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlayerId(p.id);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-secondary/60"
                    >
                      <span className="truncate">
                        <span className="mr-2 font-mono text-muted-foreground">#{idx + 1}</span>
                        <span className="font-semibold text-foreground">{p.name}</span>{' '}
                        <span className="text-muted-foreground">({p.teamCode})</span>
                      </span>
                      <span className="font-mono font-bold text-primary tabular-nums">
                        {p.seasonFantasyPoints} DP
                      </span>
                    </button>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Shield className="h-4 w-4 text-primary" />
                    {isEs ? 'Líderes defensivos (ROB + TAP)' : 'Defensive Leaders (STL + BLK)'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {analytics.leadersByDefense.slice(0, 8).map((p, idx) => (
                    <button
                      key={p.playerId}
                      type="button"
                      onClick={() => {
                        setSelectedPlayerId(p.playerId);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-secondary/60"
                    >
                      <span className="truncate">
                        <span className="mr-2 font-mono text-muted-foreground">#{idx + 1}</span>
                        <span className="font-semibold text-foreground">{p.name}</span>{' '}
                        <span className="text-muted-foreground">({p.teamCode})</span>
                      </span>
                      <span className="font-mono text-foreground tabular-nums">
                        {p.stlTotal}R / {p.blkTotal}T
                      </span>
                    </button>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <HeartPulse className="h-4 w-4 text-destructive" />
                    {isEs ? 'Parte médico global' : 'League Medical Report'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {analytics.medicalReport.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      {isEs ? 'Sin bajas activas en la liga.' : 'No active injuries or bans.'}
                    </p>
                  ) : (
                    analytics.medicalReport.slice(0, 8).map((p) => (
                      <button
                        key={p.playerId}
                        type="button"
                        onClick={() => {
                          setSelectedPlayerId(p.playerId);
                        }}
                        className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-xs hover:bg-secondary/60"
                      >
                        <span className="truncate">
                          <span className="font-semibold text-foreground">{p.name}</span>{' '}
                          <span className="text-muted-foreground">({p.teamCode})</span>
                        </span>
                        <Badge variant={p.status === 'QUESTIONABLE' ? 'warning' : 'danger'}>
                          {p.gamesOutRemaining > 0 ? `${String(p.gamesOutRemaining)}p` : p.status}
                        </Badge>
                      </button>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )
      ) : null}

      {activeTab === 'playoffs' ? (
        playoffsQuery.isLoading ? (
          <LoadingSkeletonCard />
        ) : !playoffs ? (
          <ErrorFallbackCard
            title={isEs ? 'No se pudo cargar el cuadro de Playoffs' : 'Could not load Playoffs'}
            onRetry={() => {
              void playoffsQuery.refetch();
            }}
          />
        ) : (
          <Card>
            <CardHeader>
              <div className="flex w-full flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Trophy className="h-5 w-5 text-primary" />
                    {isEs
                      ? `Playoffs · ${playoffs.seasonName}`
                      : `Playoffs · ${playoffs.seasonName}`}
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {playoffs.playoffsEnabled
                      ? isEs
                        ? 'Los 8 mejores de la liga regular disputan Cuartos, Semifinales y Final a partido único.'
                        : 'Top 8 regular-season teams compete in single-elimination Quarterfinals, Semifinals, and Final.'
                      : isEs
                        ? 'Los playoffs están desactivados en las reglas de esta liga.'
                        : 'Playoffs are disabled in this league ruleset.'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ViewModeToggle
                    ariaLabel={isEs ? 'Vista de Playoffs' : 'Playoffs view mode'}
                    value={playoffsView}
                    onChange={setPlayoffsView}
                    options={[
                      {
                        value: 'tree',
                        label: isEs ? 'Árbol SVG' : 'Bracket Tree',
                        icon: GitBranch,
                        testId: 'playoffs-view-tree',
                      },
                      {
                        value: 'cards',
                        label: isEs ? 'Tarjetas' : 'Cards',
                        icon: LayoutGrid,
                        testId: 'playoffs-view-cards',
                      },
                    ]}
                  />
                  <Badge variant="primary">{playoffs.phase}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              {playoffs.championTeamName ? (
                <div className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4">
                  <Crown className="h-6 w-6 text-primary" />
                  <div>
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                      {isEs ? 'Campeón de temporada' : 'Season Champion'}
                    </p>
                    <p className="text-base font-bold text-foreground">
                      {playoffs.championTeamName} ({playoffs.championTeamCode})
                    </p>
                  </div>
                </div>
              ) : null}

              {playoffs.quarterfinals.length === 0 ? (
                <p className="py-10 text-center text-sm text-muted-foreground">
                  {isEs
                    ? 'El cuadro de Playoffs se generará automáticamente al terminar la jornada 58.'
                    : 'The Playoff bracket will be seeded automatically once Round 58 completes.'}
                </p>
              ) : playoffsView === 'tree' ? (
                <PlayoffBracketTree playoffs={playoffs} language={language} />
              ) : (
                <div className="grid gap-6 lg:grid-cols-3">
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                      {isEs ? 'Cuartos de final' : 'Quarterfinals'}
                    </h3>
                    {playoffs.quarterfinals.map((m) => (
                      <BracketMatchCard key={m.matchId} match={m} language={language} />
                    ))}
                  </div>
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                      {isEs ? 'Semifinales' : 'Semifinals'}
                    </h3>
                    {playoffs.semifinals.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                        {isEs ? 'Pendiente de cuartos.' : 'Awaiting Quarterfinals.'}
                      </p>
                    ) : (
                      playoffs.semifinals.map((m) => (
                        <BracketMatchCard key={m.matchId} match={m} language={language} />
                      ))
                    )}
                  </div>
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
                      {isEs ? 'Final' : 'Championship Final'}
                    </h3>
                    {playoffs.final ? (
                      <BracketMatchCard match={playoffs.final} language={language} />
                    ) : (
                      <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                        {isEs ? 'Pendiente de semifinales.' : 'Awaiting Semifinals.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )
      ) : null}

      {activeTab === 'archive' ? (
        archiveQuery.isLoading ? (
          <LoadingSkeletonCard />
        ) : !archive ? (
          <ErrorFallbackCard
            title={isEs ? 'No se pudo cargar el archivo histórico' : 'Could not load archive'}
            onRetry={() => {
              void archiveQuery.refetch();
            }}
          />
        ) : (
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-primary" />
                    {isEs ? 'Palmarés de títulos' : 'Championship Tally'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {archive.championshipTally.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {isEs ? 'Aún no hay campeones registrados.' : 'No champions crowned yet.'}
                    </p>
                  ) : (
                    archive.championshipTally.map((row) => (
                      <div
                        key={row.leagueTeamId}
                        className="flex items-center justify-between rounded-md bg-secondary/30 px-3 py-2 text-xs"
                      >
                        <span className="font-semibold text-foreground">
                          {row.teamName} ({row.teamCode})
                        </span>
                        <Badge variant="primary">
                          {row.titles}{' '}
                          {row.titles === 1
                            ? isEs
                              ? 'anillo'
                              : 'title'
                            : isEs
                              ? 'anillos'
                              : 'titles'}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>{isEs ? 'Récord de jornada' : 'Single-Round Record'}</CardTitle>
                </CardHeader>
                <CardContent>
                  {archive.highestRoundScore ? (
                    <div className="rounded-lg border border-primary/30 bg-primary/10 p-4">
                      <p className="font-mono text-2xl font-bold text-primary tabular-nums">
                        {archive.highestRoundScore.totalFp} DP
                      </p>
                      <p className="mt-1 text-sm font-semibold text-foreground">
                        {archive.highestRoundScore.teamName} ({archive.highestRoundScore.teamCode})
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {archive.highestRoundScore.seasonName} · {isEs ? 'Jornada' : 'Round'}{' '}
                        {archive.highestRoundScore.roundNumber}
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {isEs ? 'Sin registros todavía.' : 'No records yet.'}
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-primary" />
                  {isEs ? 'Premios oficiales por temporada' : 'Season Awards'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {archive.awards.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    {isEs
                      ? 'Los premios (MVP, DPOY, MIP, ROY y Quinteto Ideal) se otorgarán al cerrar cada temporada.'
                      : 'Official awards (MVP, DPOY, MIP, ROY, All-League 1st Team) are announced at season end.'}
                  </p>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {archive.awards.map((award) => (
                      <div
                        key={award.id}
                        className="rounded-lg border border-border bg-secondary/20 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="primary">{award.awardType}</Badge>
                          <span className="text-[11px] text-muted-foreground">
                            {award.seasonName}
                          </span>
                        </div>
                        <p className="mt-2 font-semibold text-foreground">
                          {award.playerName} ({award.playerPosition} · {award.teamCode})
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">{award.summary}</p>
                        {award.rewardMillions > 0 ? (
                          <p className="mt-1 text-[11px] font-medium text-emerald-400">
                            +{formatMillions(award.rewardMillions)}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {isEs ? 'Máximos anotadores históricos (DP)' : 'All-Time DP Leaders'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {archive.allTimeTopPlayers.map((p, idx) => (
                  <div
                    key={p.playerInstanceId}
                    className="flex items-center justify-between rounded-md bg-secondary/20 px-3 py-1.5 text-xs"
                  >
                    <span>
                      <span className="mr-2 font-mono text-muted-foreground">#{idx + 1}</span>
                      <span className="font-semibold text-foreground">{p.name}</span>{' '}
                      <span className="text-muted-foreground">
                        ({p.position} · {p.teamCode} · {p.gamesPlayed}G)
                      </span>
                    </span>
                    <span className="font-mono font-bold text-primary tabular-nums">
                      {p.totalFp} DP ({p.avgFp}/G)
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )
      ) : null}

      <PlayerDetailModal
        leagueId={leagueId}
        playerId={selectedPlayerId}
        onClose={() => {
          setSelectedPlayerId(null);
        }}
      />
    </div>
  );
}
