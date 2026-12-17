import type { TrainingFocus } from '@dreamfive/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { Dumbbell, LayoutGrid, List, PieChart, Shield } from 'lucide-react';
import { useMemo, useState } from 'react';

import { TeamLogo } from '@/components/players/PlayerBadges';
import { PlayerCard } from '@/components/players/PlayerCard';
import { PlayerDetailModal } from '@/components/players/PlayerDetailModal';
import { PlayerTable } from '@/components/players/PlayerTable';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useToast } from '@/components/ui/toast-context';
import { SquadCompositionVisual } from '@/components/visuals/SquadCompositionVisual';
import { usePersistedViewMode } from '@/components/visuals/use-persisted-view-mode';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions, formatStatNumber } from '@/lib/formatters';
import { leaguesApi, lineupApi, playersApi, teamsApi } from '@/services/dreamfive-api';
import { mapPlayerDtoToUi } from '@/services/mappers';

const TRAINING_OPTIONS: readonly {
  readonly value: TrainingFocus;
  readonly labelEs: string;
  readonly labelEn: string;
}[] = [
  { value: 'OFFENSE', labelEs: 'Ataque', labelEn: 'Offense' },
  { value: 'DEFENSE', labelEs: 'Defensa', labelEn: 'Defense' },
  { value: 'PLAYMAKING', labelEs: 'Dirección', labelEn: 'Playmaking' },
  { value: 'REBOUNDING', labelEs: 'Rebote', labelEn: 'Rebounding' },
  { value: 'ATHLETICISM', labelEs: 'Físico', labelEn: 'Athleticism' },
  { value: 'IQ', labelEs: 'IQ táctico', labelEn: 'Basketball IQ' },
];

export function TeamsPage() {
  const { activeLeague, preferences } = useDreamFiveState();
  const { t, f, language } = useI18n();
  const isEs = language === 'es';
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const location = useLocation();
  const urlTeamId = useMemo(
    () => new URLSearchParams(location.searchStr).get('teamId'),
    [location.searchStr],
  );
  const [prevUrlTeamId, setPrevUrlTeamId] = useState(urlTeamId);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(urlTeamId);
  const [viewMode, setViewMode] = usePersistedViewMode('dreamfive.teamsViewMode', 'table', [
    'visual',
    'table',
    'cards',
  ] as const);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [trainingOpen, setTrainingOpen] = useState(false);

  if (urlTeamId !== prevUrlTeamId) {
    setPrevUrlTeamId(urlTeamId);
    setSelectedTeamId(urlTeamId);
  }

  const leagueId = activeLeague?.id ?? null;

  const teamsQuery = useQuery({
    queryKey: ['league', leagueId, 'teams'],
    queryFn: () => teamsApi.list(leagueId ?? ''),
    enabled: leagueId !== null,
  });

  const resolvedTeamId = selectedTeamId ?? activeLeague?.userTeamId ?? null;

  const teamDetailQuery = useQuery({
    queryKey: ['league', leagueId, 'team', resolvedTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', resolvedTeamId ?? ''),
    enabled: leagueId !== null && resolvedTeamId !== null,
  });

  const leagueDetailQuery = useQuery({
    queryKey: ['league', leagueId, 'detail'],
    queryFn: () => leaguesApi.detail(leagueId ?? ''),
    enabled: leagueId !== null && resolvedTeamId === activeLeague?.userTeamId,
    staleTime: 60_000,
  });

  const lineupQuery = useQuery({
    queryKey: ['league', leagueId, 'lineup', 'next'],
    queryFn: () => lineupApi.get(leagueId ?? ''),
    enabled: leagueId !== null && resolvedTeamId === activeLeague?.userTeamId,
  });

  const trainingMutation = useMutation({
    mutationFn: ({
      playerId,
      trainingFocus,
    }: {
      readonly playerId: string;
      readonly trainingFocus: TrainingFocus | null;
    }) => playersApi.updateTraining(leagueId ?? '', playerId, trainingFocus),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['league', leagueId, 'team', resolvedTeamId],
      });
      showToast({
        tone: 'success',
        message: isEs ? 'Plan de entrenamiento guardado.' : 'Training focus updated.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.common.loadErrorTitle,
      });
    },
  });

  if (!activeLeague) {
    return <NoActiveLeagueCard />;
  }

  const starterIds = new Set<string>(
    resolvedTeamId === activeLeague.userTeamId && lineupQuery.data
      ? [
          lineupQuery.data.pgPlayerId,
          lineupQuery.data.sgPlayerId,
          lineupQuery.data.sfPlayerId,
          lineupQuery.data.pfPlayerId,
          lineupQuery.data.cPlayerId,
        ].filter((id): id is string => id !== null)
      : [],
  );

  const rawRoster = teamDetailQuery.data?.roster ?? [];
  const uiPlayers = rawRoster.map(mapPlayerDtoToUi);
  const teamSummary = teamDetailQuery.data?.team;
  const squadValue = uiPlayers.reduce((sum, p) => sum + p.priceMillions, 0);
  const maxTrainingSlots = leagueDetailQuery.data?.rules.maxTrainingSlots ?? 3;
  const activeTrainingCount = rawRoster.filter((p) => p.trainingFocus !== null).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.teams.title}
        description={t.teams.description}
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <select
              aria-label={t.teams.selectTeamAria}
              value={resolvedTeamId ?? ''}
              onChange={(e) => {
                setSelectedTeamId(e.target.value);
              }}
              className="h-auto min-h-9 max-w-full min-w-0 flex-1 rounded-md border border-border bg-surface-deep px-2.5 py-1.5 text-xs leading-snug text-foreground sm:h-9 sm:flex-initial sm:px-3 sm:py-0 sm:text-sm"
            >
              {(teamsQuery.data ?? []).map((team) => (
                <option key={team.id} value={team.id}>
                  #{team.rank} · {team.name} ({team.code})
                  {team.isUserTeam
                    ? ` · ${t.teams.yourTeamTag}`
                    : team.isCpuControlled
                      ? ` · ${t.common.cpuShort}`
                      : ''}
                </option>
              ))}
            </select>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant={viewMode === 'visual' ? 'primary' : 'outline'}
                size="sm"
                aria-label={isEs ? 'Vista visual' : 'Visual view'}
                onClick={() => {
                  setViewMode('visual');
                }}
              >
                <PieChart className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === 'table' ? 'primary' : 'outline'}
                size="sm"
                aria-label={t.teams.tableViewAria}
                onClick={() => {
                  setViewMode('table');
                }}
              >
                <List className="h-4 w-4" />
              </Button>
              <Button
                variant={viewMode === 'cards' ? 'primary' : 'outline'}
                size="sm"
                aria-label={t.teams.cardsViewAria}
                onClick={() => {
                  setViewMode('cards');
                }}
              >
                <LayoutGrid className="h-4 w-4" />
              </Button>
            </div>
          </div>
        }
      />

      {teamDetailQuery.isError ? (
        <ErrorFallbackCard
          title={t.teams.loadError}
          description={
            teamDetailQuery.error instanceof Error
              ? teamDetailQuery.error.message
              : t.common.loadErrorDesc
          }
          onRetry={() => {
            void teamDetailQuery.refetch();
          }}
        />
      ) : teamDetailQuery.isLoading || !teamSummary ? (
        <LoadingSkeletonCard />
      ) : (
        <>
          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-3.5 sm:gap-4 sm:pt-5">
              <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                <TeamLogo code={teamSummary.code} name={teamSummary.name} size="md" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-display text-lg font-bold tracking-wider text-foreground uppercase sm:text-xl">
                      {teamSummary.name}
                    </h2>
                    <Badge variant="info">{teamSummary.tacticalPlan ?? 'BALANCED'}</Badge>
                    {!teamSummary.isUserTeam ? (
                      <Badge variant="outline">
                        {teamSummary.isCpuControlled
                          ? t.common.cpuAuto
                          : teamSummary.managerUsername}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {f(t.teams.rankRecord, {
                      rank: teamSummary.rank,
                      wins: teamSummary.wins,
                      losses: teamSummary.losses,
                      dp: formatStatNumber(teamSummary.totalFantasyPoints),
                    })}
                  </p>
                </div>
              </div>

              <div className="grid w-full grid-cols-3 gap-2 border-t border-border/60 pt-2.5 text-center sm:flex sm:w-auto sm:items-center sm:justify-end sm:gap-6 sm:border-t-0 sm:pt-0 sm:text-right">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase sm:text-[11px]">
                    {t.teams.squadValue}
                  </p>
                  <p className="font-display text-base font-bold text-foreground tabular-nums sm:text-xl">
                    {formatMillions(squadValue)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase sm:text-[11px]">
                    {t.teams.budget}
                  </p>
                  <p className="font-display text-base font-bold text-primary tabular-nums sm:text-xl">
                    {formatMillions(teamSummary.budgetMillions)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase sm:text-[11px]">
                    {t.teams.playersCount}
                  </p>
                  <p className="flex items-center justify-center gap-1 font-display text-base font-bold text-foreground tabular-nums sm:justify-end sm:text-xl">
                    <Shield className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" />
                    {uiPlayers.length}/18
                  </p>
                </div>
              </div>

              <div className="grid w-full grid-cols-5 gap-1.5 border-t border-border/60 pt-3">
                {(['PG', 'SG', 'SF', 'PF', 'C'] as const).map((pos) => {
                  const posPlayers = rawRoster.filter((p) => p.position === pos);
                  const healthyCount = posPlayers.filter((p) => p.status === 'HEALTHY').length;
                  const avgOvr =
                    posPlayers.length > 0
                      ? Math.round(
                          posPlayers.reduce((sum, p) => sum + p.overallRating, 0) /
                            posPlayers.length,
                        )
                      : 0;
                  return (
                    <div
                      key={pos}
                      className="rounded-md border border-border/70 bg-surface-deep/70 px-2 py-1.5 text-center"
                    >
                      <p className="font-display text-xs font-bold text-primary">{pos}</p>
                      <p className="text-[11px] font-semibold text-foreground tabular-nums">
                        {healthyCount}/{posPlayers.length}
                      </p>
                      <p className="text-[10px] text-muted-foreground tabular-nums">OVR {avgOvr}</p>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {teamSummary.isUserTeam ? (
            <Card>
              <CardHeader className="py-3">
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Dumbbell className="h-4 w-4 text-primary" />
                    {isEs ? 'Plan de desarrollo y entrenamiento' : 'Player Development & Training'}
                    <Badge variant="primary">
                      {activeTrainingCount}/{maxTrainingSlots}
                    </Badge>
                  </CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setTrainingOpen((prev) => !prev);
                    }}
                  >
                    {trainingOpen
                      ? isEs
                        ? 'Ocultar'
                        : 'Hide'
                      : isEs
                        ? 'Gestionar entrenos'
                        : 'Manage training'}
                  </Button>
                </div>
              </CardHeader>
              {!trainingOpen && activeTrainingCount > 0 ? (
                <CardContent className="flex flex-wrap gap-1.5 pt-0 pb-3">
                  {rawRoster
                    .filter((p) => p.trainingFocus !== null)
                    .map((p) => {
                      const focusOpt = TRAINING_OPTIONS.find((o) => o.value === p.trainingFocus);
                      return (
                        <Badge key={p.id} variant="outline" className="text-[11px]">
                          {p.name} ({p.position}) ·{' '}
                          {focusOpt
                            ? isEs
                              ? focusOpt.labelEs
                              : focusOpt.labelEn
                            : p.trainingFocus}
                        </Badge>
                      );
                    })}
                </CardContent>
              ) : null}
              {trainingOpen ? (
                <CardContent className="space-y-2.5 pt-0">
                  <p className="text-xs text-muted-foreground">
                    {isEs
                      ? `Asigna hasta ${String(maxTrainingSlots)} jugadores a un foco específico para potenciar su atributo objetivo cada evaluación y pretemporada.`
                      : `Assign up to ${String(maxTrainingSlots)} players to a targeted training focus for mid-season and offseason attribute growth.`}
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {rawRoster.map((p) => {
                      const hasFocus = p.trainingFocus !== null;
                      const limitReached = !hasFocus && activeTrainingCount >= maxTrainingSlots;
                      const focusStat =
                        p.trainingFocus === 'OFFENSE'
                          ? p.offense
                          : p.trainingFocus === 'DEFENSE'
                            ? p.defense
                            : p.trainingFocus === 'PLAYMAKING'
                              ? p.playmaking
                              : p.trainingFocus === 'REBOUNDING'
                                ? p.rebounding
                                : p.trainingFocus === 'ATHLETICISM'
                                  ? p.athleticism
                                  : p.trainingFocus === 'IQ'
                                    ? p.iq
                                    : null;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-surface-deep/60 px-2.5 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-foreground">{p.name}</p>
                            <p className="text-[10px] text-muted-foreground">
                              {p.position} · {p.age} {t.common.yearsOld} · OVR {p.overallRating}
                              {focusStat !== null ? ` · Focus ${String(focusStat)} → +` : ''}
                            </p>
                          </div>
                          <select
                            aria-label={`${isEs ? 'Entrenamiento de' : 'Training for'} ${p.name}`}
                            disabled={trainingMutation.isPending || limitReached}
                            value={p.trainingFocus ?? ''}
                            onChange={(e) => {
                              const nextFocus = (e.target.value || null) as TrainingFocus | null;
                              trainingMutation.mutate({
                                playerId: p.id,
                                trainingFocus: nextFocus,
                              });
                            }}
                            className="min-h-[38px] rounded border border-border bg-card px-2.5 py-1 text-xs text-foreground disabled:opacity-50"
                          >
                            <option value="">{isEs ? 'Sin foco' : 'None'}</option>
                            {TRAINING_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {isEs ? opt.labelEs : opt.labelEn}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              ) : null}
            </Card>
          ) : null}

          {viewMode === 'visual' ? (
            <SquadCompositionVisual
              roster={rawRoster}
              language={language}
              onSelectPlayer={(playerId) => {
                setSelectedPlayerId(playerId);
              }}
            />
          ) : viewMode === 'table' ? (
            <PlayerTable
              players={uiPlayers}
              compact={preferences.compactTables}
              showDelta
              starterIds={starterIds}
              onSelectPlayer={(player) => {
                setSelectedPlayerId(player.id);
              }}
            />
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
              {uiPlayers.map((player) => (
                <PlayerCard
                  key={player.id}
                  player={player}
                  isStarter={starterIds.has(player.id)}
                  showTeam={false}
                  onSelect={(item) => {
                    setSelectedPlayerId(item.id);
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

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
