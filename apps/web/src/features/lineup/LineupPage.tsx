import type { TacticalPlan } from '@dreamfive/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CircleDot,
  Layers,
  LayoutGrid,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Unlock,
} from 'lucide-react';
import { useState } from 'react';

import { HalfCourtLineup } from '@/components/lineup/HalfCourtLineup';
import { LineupDepthLanes } from '@/components/visuals/LineupDepthLanes';
import {
  AvailabilityBadge,
  PlayerAvatar,
  PositionBadge,
  RoleBadge,
} from '@/components/players/PlayerBadges';
import { uiToContextTarget, usePlayerContextMenu } from '@/components/players/player-context';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { useToast } from '@/components/ui/toast-context';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions, formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { lineupApi, teamsApi } from '@/services/dreamfive-api';
import { mapPlayerDtoToUi } from '@/services/mappers';
import type { Position } from '@/types/fantasy';

const POSITIONS: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

const LINEUP_VIEW_STORAGE_KEY = 'dreamfive.lineupViewMode';

const TACTICAL_PLANS: readonly {
  readonly id: TacticalPlan;
  readonly labelEs: string;
  readonly labelEn: string;
  readonly descEs: string;
  readonly descEn: string;
  readonly dpMultiplier: number;
  readonly impactEs: string;
  readonly impactEn: string;
}[] = [
  {
    id: 'BALANCED',
    labelEs: 'Equilibrado',
    labelEn: 'Balanced',
    descEs: 'Ritmo estándar sin penalizaciones.',
    descEn: 'Standard pace with balanced rotation.',
    dpMultiplier: 1.0,
    impactEs: 'Neutro · 0% fatiga extra',
    impactEn: 'Neutral · 0% extra fatigue',
  },
  {
    id: 'FAST_PACE',
    labelEs: 'Ritmo rápido',
    labelEn: 'Fast Pace',
    descEs: '+Posesiones, +PTS/AST, ligero aumento de pérdidas y desgaste.',
    descEn: 'Higher tempo, more PTS/AST, slightly higher turnovers & fatigue.',
    dpMultiplier: 1.03,
    impactEs: '+5% ritmo · +PTS/AST · +TOV',
    impactEn: '+5% pace · +PTS/AST · +TOV',
  },
  {
    id: 'LOCKDOWN_DEFENSE',
    labelEs: 'Defensa férrea',
    labelEn: 'Lockdown Defense',
    descEs: '+Robos/Tapones y menor anotación rival; menos posesiones.',
    descEn: 'Boosts STL/BLK and slows opponent scoring; fewer possessions.',
    dpMultiplier: 1.01,
    impactEs: '+12% ROB/TAP · -4% ritmo rival',
    impactEn: '+12% STL/BLK · -4% opp pace',
  },
  {
    id: 'PERIMETER_SHOOTING',
    labelEs: 'Tiro exterior',
    labelEn: 'Perimeter Shooting',
    descEs: '+Intentos y acierto de triple; menor dominio en el rebote.',
    descEn: 'More 3PT volume & efficiency; slightly fewer rebounds.',
    dpMultiplier: 1.02,
    impactEs: '+10% 3PT · -4% REB',
    impactEn: '+10% 3PT · -4% REB',
  },
  {
    id: 'SHORT_ROTATION',
    labelEs: 'Rotación corta',
    labelEn: 'Short Rotation',
    descEs: '+Minutos para titulares (+DP); mayor fatiga y riesgo de lesión.',
    descEn: 'Extra starter minutes (+DP); higher fatigue & injury risk.',
    dpMultiplier: 1.05,
    impactEs: '+6% min titulares · +riesgo lesión',
    impactEn: '+6% starter min · +injury risk',
  },
];

function readInitialViewMode(): 'court' | 'depth' | 'cards' {
  if (typeof window === 'undefined') return 'court';
  try {
    const saved = window.localStorage.getItem(LINEUP_VIEW_STORAGE_KEY);
    if (saved === 'cards' || saved === 'depth' || saved === 'court') {
      return saved;
    }
    return 'court';
  } catch {
    return 'court';
  }
}

export function LineupPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { getTriggerProps } = usePlayerContextMenu();
  const { activeLeague } = useDreamFiveState();
  const { t, f, language } = useI18n();
  const isEs = language === 'es';
  const leagueId = activeLeague?.id ?? null;

  const [viewMode, setViewMode] = useState<'court' | 'depth' | 'cards'>(readInitialViewMode);
  const [draftState, setDraftState] = useState<{
    readonly leagueId: string;
    readonly map: Record<Position, string>;
    readonly backups: Record<Position, string | null>;
  } | null>(null);

  const changeViewMode = (mode: 'court' | 'depth' | 'cards') => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(LINEUP_VIEW_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors in restricted contexts
    }
  };

  const lineupQuery = useQuery({
    queryKey: ['league', leagueId, 'lineup', 'next'],
    queryFn: () => lineupApi.get(leagueId ?? ''),
    enabled: leagueId !== null,
  });

  const rosterQuery = useQuery({
    queryKey: ['league', leagueId, 'team', activeLeague?.userTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', activeLeague?.userTeamId ?? ''),
    enabled: leagueId !== null && activeLeague?.userTeamId !== undefined,
  });

  const baseStarters: Record<Position, string> = {
    PG: lineupQuery.data?.pgPlayerId ?? '',
    SG: lineupQuery.data?.sgPlayerId ?? '',
    SF: lineupQuery.data?.sfPlayerId ?? '',
    PF: lineupQuery.data?.pfPlayerId ?? '',
    C: lineupQuery.data?.cPlayerId ?? '',
  };
  const baseBackups: Record<Position, string | null> = {
    PG: lineupQuery.data?.backupPgPlayerId ?? null,
    SG: lineupQuery.data?.backupSgPlayerId ?? null,
    SF: lineupQuery.data?.backupSfPlayerId ?? null,
    PF: lineupQuery.data?.backupPfPlayerId ?? null,
    C: lineupQuery.data?.backupCPlayerId ?? null,
  };
  const starters =
    draftState && leagueId && draftState.leagueId === leagueId ? draftState.map : baseStarters;
  const backups =
    draftState && leagueId && draftState.leagueId === leagueId ? draftState.backups : baseBackups;

  const tacticsMutation = useMutation({
    mutationFn: (tacticalPlan: TacticalPlan) =>
      teamsApi.updateTactics(leagueId ?? '', tacticalPlan),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['league', leagueId, 'team', activeLeague?.userTeamId],
        }),
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'teams'] }),
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'statistics'] }),
      ]);
      showToast({
        tone: 'success',
        message: isEs ? 'Plan táctico actualizado.' : 'Tactical plan updated.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.lineup.saveErrFallback,
      });
    },
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      lineupApi.save(
        leagueId ?? '',
        {
          pgPlayerId: starters.PG,
          sgPlayerId: starters.SG,
          sfPlayerId: starters.SF,
          pfPlayerId: starters.PF,
          cPlayerId: starters.C,
          backupPgPlayerId: backups.PG && backups.PG !== starters.PG ? backups.PG : null,
          backupSgPlayerId: backups.SG && backups.SG !== starters.SG ? backups.SG : null,
          backupSfPlayerId: backups.SF && backups.SF !== starters.SF ? backups.SF : null,
          backupPfPlayerId: backups.PF && backups.PF !== starters.PF ? backups.PF : null,
          backupCPlayerId: backups.C && backups.C !== starters.C ? backups.C : null,
        },
        lineupQuery.data?.roundNumber,
      ),
    onSuccess: async (saved) => {
      setDraftState(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'lineup'] }),
        queryClient.invalidateQueries({
          queryKey: ['league', leagueId, 'team', activeLeague?.userTeamId],
        }),
        queryClient.invalidateQueries({ queryKey: ['leagues'] }),
      ]);
      showToast({
        tone: 'success',
        title: t.lineup.savedToastTitle,
        message: f(t.lineup.savedToastMsg, { round: saved.roundNumber }),
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        title: t.lineup.saveErrTitle,
        message: err instanceof Error ? err.message : t.lineup.saveErrFallback,
      });
    },
  });

  if (!activeLeague) {
    return <NoActiveLeagueCard />;
  }

  const roster = (rosterQuery.data?.roster ?? []).map(mapPlayerDtoToUi);
  const byId = new Map(roster.map((p) => [p.id, p]));
  const isLocked = lineupQuery.data?.isLocked ?? false;
  const starterSet = new Set(Object.values(starters).filter(Boolean));
  const hasChanges =
    lineupQuery.data !== undefined &&
    POSITIONS.some(
      (pos) => starters[pos] !== baseStarters[pos] || backups[pos] !== baseBackups[pos],
    );
  const currentTacticalPlan: TacticalPlan = rosterQuery.data?.team.tacticalPlan ?? 'BALANCED';
  const autoSubLog = lineupQuery.data?.autoSubLog ?? [];
  const targetRound = lineupQuery.data?.roundNumber ?? activeLeague.currentRoundNumber + 1;

  const projectedAvgDp = Object.values(starters).reduce((sum, id) => {
    const player = byId.get(id);
    return sum + (player ? player.stats.fpPerGame : 0);
  }, 0);
  const activePlanMeta = TACTICAL_PLANS.find((p) => p.id === currentTacticalPlan) ?? {
    id: 'BALANCED' as TacticalPlan,
    labelEs: 'Equilibrado',
    labelEn: 'Balanced',
    descEs: 'Ritmo estándar sin penalizaciones.',
    descEn: 'Standard pace with balanced rotation.',
    dpMultiplier: 1.0,
    impactEs: 'Neutro · 0% fatiga extra',
    impactEn: 'Neutral · 0% extra fatigue',
  };
  const tacticalProjectedDp = Math.round(projectedAvgDp * activePlanMeta.dpMultiplier * 10) / 10;

  const handleAutoPickHealthyBestFive = () => {
    if (!leagueId || isLocked || roster.length === 0) return;
    const nextMap = { ...starters };
    const nextBackups = { ...backups };
    const statusScore = (status: string) =>
      status === 'Healthy' ? 3 : status === 'Questionable' ? 2 : 1;

    for (const pos of POSITIONS) {
      const sorted = roster
        .filter((p) => p.position === pos)
        .sort(
          (a, b) =>
            statusScore(b.status) - statusScore(a.status) ||
            b.stats.fpPerGame - a.stats.fpPerGame ||
            b.priceMillions - a.priceMillions,
        );
      if (sorted[0]) {
        nextMap[pos] = sorted[0].id;
      }
      nextBackups[pos] = sorted[1]?.id ?? null;
    }

    setDraftState({
      leagueId,
      map: nextMap,
      backups: nextBackups,
    });
    showToast({
      tone: 'info',
      message: isEs
        ? 'Mejor quinteto sano y auto-sustitutos sugeridos. Pulsa Guardar para confirmar.'
        : 'Best healthy starters & auto-sub backups picked. Click Save to apply.',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.lineup.title}
        description={f(t.lineup.description, {
          round: targetRound,
          leagueName: activeLeague.name,
        })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isLocked ? 'warning' : 'success'}>
              {isLocked ? (
                <>
                  <Lock className="h-3 w-3" />
                  {f(t.lineup.roundLockedBadge, { round: targetRound })}
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" />
                  {f(t.lineup.roundOpenBadge, { round: targetRound })}
                </>
              )}
            </Badge>
            <div
              role="group"
              aria-label={isEs ? 'Vista de alineación' : 'Lineup view mode'}
              className="inline-flex items-center rounded-md border border-border bg-surface-deep p-0.5"
            >
              <button
                type="button"
                data-testid="lineup-view-court"
                aria-pressed={viewMode === 'court'}
                onClick={() => {
                  changeViewMode('court');
                }}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1 rounded px-2 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-2.5',
                  viewMode === 'court'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <CircleDot className="h-3.5 w-3.5" />
                <span>{isEs ? 'Media cancha' : 'Half Court'}</span>
              </button>
              <button
                type="button"
                data-testid="lineup-view-depth"
                aria-pressed={viewMode === 'depth'}
                onClick={() => {
                  changeViewMode('depth');
                }}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1 rounded px-2 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-2.5',
                  viewMode === 'depth'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{isEs ? 'Profundidad' : 'Depth'}</span>
              </button>
              <button
                type="button"
                data-testid="lineup-view-cards"
                aria-pressed={viewMode === 'cards'}
                onClick={() => {
                  changeViewMode('cards');
                }}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1 rounded px-2 text-xs font-semibold transition-colors sm:gap-1.5 sm:px-2.5',
                  viewMode === 'cards'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>{isEs ? 'Tarjetas' : 'Cards'}</span>
              </button>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={isLocked || roster.length === 0}
              onClick={handleAutoPickHealthyBestFive}
              title={
                isEs
                  ? 'Selecciona el mejor quinteto sano y sus auto-sustitutos'
                  : 'Pick the highest-DP healthy starting five and backups'
              }
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              <span className="hidden sm:inline">
                {isEs ? 'Auto-alinear mejor 5' : 'Auto-pick best 5'}
              </span>
              <span className="sm:hidden">{isEs ? 'Auto 5' : 'Auto 5'}</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!hasChanges || !lineupQuery.data || isLocked}
              onClick={() => {
                setDraftState(null);
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.lineup.restoreBtn}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!hasChanges || isLocked || saveMutation.isPending || starterSet.size !== 5}
              onClick={() => {
                saveMutation.mutate();
              }}
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? t.lineup.savingBtn : t.lineup.saveBtn}
            </Button>
          </div>
        }
      />

      {lineupQuery.isError || rosterQuery.isError ? (
        <ErrorFallbackCard
          title={t.lineup.loadError}
          description={
            (lineupQuery.error instanceof Error ? lineupQuery.error.message : null) ??
            (rosterQuery.error instanceof Error
              ? rosterQuery.error.message
              : t.common.loadErrorDesc)
          }
        />
      ) : lineupQuery.isLoading || rosterQuery.isLoading ? (
        <LoadingSkeletonCard />
      ) : (
        <>
          <Card>
            <CardContent className="space-y-4 pt-3.5 sm:pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div>
                  <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {f(t.lineup.selectedTitle, { teamName: activeLeague.userTeamName })}
                  </p>
                  {isLocked ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {f(t.lineup.lockedWarning, {
                        minutes: lineupQuery.data?.lockMinutesBeforeTipoff ?? 5,
                        round: targetRound,
                      })}
                    </p>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground uppercase">
                    {t.lineup.projectedAvgLabel}
                  </p>
                  <p className="font-display text-xl font-bold text-primary tabular-nums sm:text-2xl">
                    {formatStatNumber(tacticalProjectedDp)} {t.common.dp}
                  </p>
                  <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
                    {isEs ? activePlanMeta.impactEs : activePlanMeta.impactEn}
                  </p>
                </div>
              </div>

              <div className="border-t border-border/60 pt-3">
                <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  <Sliders className="h-3.5 w-3.5 text-primary" />
                  <span>{isEs ? 'Plan táctico del equipo' : 'Team Tactical Game Plan'}</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {TACTICAL_PLANS.map((plan) => {
                    const active = currentTacticalPlan === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        disabled={tacticsMutation.isPending}
                        onClick={() => {
                          if (!active) {
                            tacticsMutation.mutate(plan.id);
                          }
                        }}
                        className={cn(
                          'cursor-pointer rounded-lg border p-2.5 text-left transition-colors disabled:opacity-60',
                          active
                            ? 'border-primary bg-primary/15 text-foreground'
                            : 'border-border/70 bg-surface-deep/60 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                        )}
                      >
                        <p className="text-xs font-semibold text-foreground">
                          {isEs ? plan.labelEs : plan.labelEn}
                        </p>
                        <p className="mt-0.5 text-[10px] leading-snug text-muted-foreground">
                          {isEs ? plan.descEs : plan.descEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {autoSubLog.length > 0 ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div className="space-y-1">
                    <p className="font-semibold text-foreground">
                      {isEs ? 'Auto-sustituciones activadas' : 'Auto-substitutions triggered'}
                    </p>
                    {autoSubLog.map((entry, idx) => (
                      <p key={idx} className="text-muted-foreground">
                        {entry.position}: {entry.originalPlayerName} → {entry.substitutePlayerName}{' '}
                        ({entry.reason})
                      </p>
                    ))}
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {viewMode === 'court' ? (
            <HalfCourtLineup
              roster={roster}
              starters={starters}
              backups={backups}
              isLocked={isLocked}
              tacticalPlanLabel={isEs ? activePlanMeta.labelEs : activePlanMeta.labelEn}
              onSelectStarter={(pos, playerId) => {
                if (!leagueId) return;
                setDraftState({
                  leagueId,
                  map: { ...starters, [pos]: playerId },
                  backups: {
                    ...backups,
                    [pos]: backups[pos] === playerId ? null : backups[pos],
                  },
                });
              }}
              onSelectBackup={(pos, playerId) => {
                if (!leagueId) return;
                setDraftState({
                  leagueId,
                  map: starters,
                  backups: { ...backups, [pos]: playerId },
                });
              }}
            />
          ) : viewMode === 'depth' ? (
            <LineupDepthLanes
              roster={roster}
              starters={starters}
              backups={backups}
              isLocked={isLocked}
              onSelectStarter={(pos, playerId) => {
                if (!leagueId) return;
                setDraftState({
                  leagueId,
                  map: { ...starters, [pos]: playerId },
                  backups: {
                    ...backups,
                    [pos]: backups[pos] === playerId ? null : backups[pos],
                  },
                });
              }}
              onSelectBackup={(pos, playerId) => {
                if (!leagueId) return;
                setDraftState({
                  leagueId,
                  map: starters,
                  backups: { ...backups, [pos]: playerId },
                });
              }}
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
              {POSITIONS.map((pos) => {
                const selectedId = starters[pos];
                const selectedPlayer = byId.get(selectedId);
                const candidates = roster.filter((p) => p.position === pos);

                return (
                  <Card
                    key={pos}
                    data-testid={`lineup-slot-${pos}`}
                    className={cn(
                      'flex flex-col overflow-hidden bg-gradient-to-b from-card to-surface-deep',
                      selectedPlayer?.status === 'Injured' || selectedPlayer?.status === 'Suspended'
                        ? 'border-amber-500/50'
                        : 'border-primary/35',
                    )}
                  >
                    <CardHeader className="border-b border-border/60 bg-surface-elevated/80 px-4 py-3">
                      <div className="flex h-6 items-center justify-between gap-2">
                        <PositionBadge position={pos} />
                        <span className="truncate text-[11px] font-semibold tracking-wider whitespace-nowrap text-muted-foreground uppercase">
                          {t.positions[pos]}
                        </span>
                      </div>
                    </CardHeader>
                    <CardContent className="flex flex-1 flex-col gap-4 pt-4">
                      {selectedPlayer ? (
                        <div
                          {...getTriggerProps(uiToContextTarget(selectedPlayer))}
                          title={t.lineup.contextHint}
                          className="flex h-[244px] cursor-context-menu flex-col justify-between rounded-lg border border-border/80 bg-surface-deep/85 p-3 transition-colors hover:border-primary/50"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <PlayerAvatar
                                initials={selectedPlayer.initials}
                                name={selectedPlayer.name}
                                seed={selectedPlayer.id}
                                teamCode={selectedPlayer.teamAbbr}
                                highlight
                              />
                              <div className="shrink-0 text-right">
                                <p className="text-[11px] font-medium whitespace-nowrap text-muted-foreground tabular-nums">
                                  {formatMillions(selectedPlayer.priceMillions)}
                                </p>
                                <p className="text-xs font-semibold whitespace-nowrap text-foreground tabular-nums">
                                  {selectedPlayer.age} {t.common.yearsOld}
                                </p>
                              </div>
                            </div>

                            <div className="mt-2.5 flex h-11 items-center">
                              <p className="line-clamp-2 text-sm leading-tight font-semibold text-foreground">
                                {selectedPlayer.name}
                              </p>
                            </div>

                            <div className="mt-2 flex flex-col items-start gap-2">
                              <RoleBadge role={selectedPlayer.role} />
                              <AvailabilityBadge status={selectedPlayer.status} />
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5 rounded-md border border-border/60 bg-surface-elevated px-1.5 py-1.5 text-center">
                            <div>
                              <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                                {t.playerUi.ptsCol}
                              </p>
                              <p className="text-xs font-bold text-foreground tabular-nums">
                                {formatStatNumber(selectedPlayer.stats.pts)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                                {t.playerUi.rebCol}
                              </p>
                              <p className="text-xs font-bold text-foreground tabular-nums">
                                {formatStatNumber(selectedPlayer.stats.reb)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                                {t.playerUi.astCol}
                              </p>
                              <p className="text-xs font-bold text-foreground tabular-nums">
                                {formatStatNumber(selectedPlayer.stats.ast)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[9px] font-semibold text-primary uppercase">
                                {t.common.dp}
                              </p>
                              <p className="font-display text-xs font-bold text-primary tabular-nums">
                                {formatStatNumber(selectedPlayer.stats.fpPerGame)}
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex h-[244px] items-center justify-center rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                          {f(t.lineup.emptySlot, { pos })}
                        </div>
                      )}

                      <div className="flex-1 space-y-2 border-t border-border/70 pt-3">
                        <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {f(t.lineup.optionsWithCount, { count: candidates.length })}
                        </p>
                        <div className="space-y-1.5">
                          {candidates.map((candidate) => {
                            const isChosen = candidate.id === selectedId;
                            return (
                              <button
                                key={candidate.id}
                                type="button"
                                aria-pressed={isChosen}
                                disabled={isLocked}
                                {...getTriggerProps(uiToContextTarget(candidate))}
                                onClick={() => {
                                  if (!leagueId) return;
                                  setDraftState({
                                    leagueId,
                                    map: { ...starters, [pos]: candidate.id },
                                    backups: {
                                      ...backups,
                                      [pos]: backups[pos] === candidate.id ? null : backups[pos],
                                    },
                                  });
                                }}
                                className={cn(
                                  'flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                                  isChosen
                                    ? 'border-primary bg-primary/15 text-foreground'
                                    : 'border-border/70 bg-surface-deep/75 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                                )}
                              >
                                <span className="truncate font-medium">{candidate.name}</span>
                                <span className="shrink-0 font-display font-bold tabular-nums">
                                  {formatStatNumber(candidate.stats.fpPerGame)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-3 border-t border-border/60 pt-2.5">
                          <label
                            htmlFor={`backup-select-${pos}`}
                            className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase"
                          >
                            <RefreshCw className="h-3 w-3 text-primary" />
                            {isEs ? 'Auto-sustituto (si baja)' : 'Auto-sub backup'}
                          </label>
                          <select
                            id={`backup-select-${pos}`}
                            disabled={isLocked}
                            value={backups[pos] ?? ''}
                            onChange={(e) => {
                              if (!leagueId) return;
                              const val = e.target.value || null;
                              setDraftState({
                                leagueId,
                                map: starters,
                                backups: { ...backups, [pos]: val },
                              });
                            }}
                            className="w-full rounded-md border border-border bg-surface-deep px-2 py-1.5 text-[11px] text-foreground disabled:opacity-60"
                          >
                            <option value="">
                              {isEs ? 'Sin suplente automático' : 'No auto-sub'}
                            </option>
                            {candidates
                              .filter((c) => c.id !== selectedId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} ({formatStatNumber(c.stats.fpPerGame)} DP)
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
