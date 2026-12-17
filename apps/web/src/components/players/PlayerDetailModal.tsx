import { localizeDisciplineReason, localizeDisqualificationReason } from '@dreamfive/shared';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Hexagon, LayoutGrid, TrendingUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  AvailabilityBadge,
  PlayerAvatar,
  PositionBadge,
  RoleBadge,
  TeamLogo,
  TrendDeltaBadge,
} from '@/components/players/PlayerBadges';
import { PlayerValuationChart } from '@/components/players/PlayerValuationChart';
import { Badge } from '@/components/ui/Badge';
import { ModalDialog } from '@/components/ui/Dialog';
import { useToast } from '@/components/ui/toast-context';
import { AttributeRadarChart } from '@/components/visuals/AttributeRadarChart';
import { usePersistedViewMode } from '@/components/visuals/use-persisted-view-mode';
import { ViewModeToggle } from '@/components/visuals/ViewModeToggle';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions, formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { playersApi, teamsApi } from '@/services/dreamfive-api';
import { mapPlayerDtoToUi } from '@/services/mappers';

export interface PlayerDetailModalProps {
  readonly leagueId: string | null;
  readonly playerId: string | null;
  readonly onClose: () => void;
}

type PlayerDetailTab = 'games' | 'market';

export function PlayerDetailModal({ leagueId, playerId, onClose }: PlayerDetailModalProps) {
  const { f, language, t } = useI18n();
  const { showToast } = useToast();
  const [prevPropPlayerId, setPrevPropPlayerId] = useState<string | null>(playerId);
  const [overridePlayerId, setOverridePlayerId] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PlayerDetailTab>('games');
  const [attrViewMode, setAttrViewMode] = usePersistedViewMode(
    'dreamfive.playerAttrViewMode',
    'radar',
    ['radar', 'classic'] as const,
  );
  const lastErrorKeyRef = useRef<string | null>(null);

  if (playerId !== prevPropPlayerId) {
    if (prevPropPlayerId === null && playerId !== null) {
      setActiveTab('games');
    }
    setPrevPropPlayerId(playerId);
    setOverridePlayerId(null);
    setSelectedTeamId(null);
  }

  const teamsQuery = useQuery({
    queryKey: ['league', leagueId, 'teams'],
    queryFn: () => teamsApi.list(leagueId ?? ''),
    enabled: leagueId !== null && playerId !== null,
    staleTime: 60_000,
  });

  const pickedTeamQuery = useQuery({
    queryKey: ['league', leagueId, 'teams', selectedTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', selectedTeamId ?? ''),
    enabled: leagueId !== null && playerId !== null && selectedTeamId !== null,
    staleTime: 30_000,
  });

  const basePlayerId = overridePlayerId ?? playerId;
  const effectivePlayerId =
    selectedTeamId !== null &&
    pickedTeamQuery.data &&
    !pickedTeamQuery.data.roster.some((p) => p.id === basePlayerId)
      ? (pickedTeamQuery.data.roster[0]?.id ?? basePlayerId)
      : basePlayerId;

  const detailQuery = useQuery({
    queryKey: ['league', leagueId, 'player', effectivePlayerId],
    queryFn: () => playersApi.detail(leagueId ?? '', effectivePlayerId ?? ''),
    enabled: leagueId !== null && effectivePlayerId !== null,
  });

  const activeTeamId = selectedTeamId ?? detailQuery.data?.player.currentTeamId ?? null;

  const teamDetailQuery = useQuery({
    queryKey: ['league', leagueId, 'teams', activeTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', activeTeamId ?? ''),
    enabled: leagueId !== null && playerId !== null && activeTeamId !== null,
    staleTime: 30_000,
  });

  const uiPlayer = detailQuery.data ? mapPlayerDtoToUi(detailQuery.data.player) : null;
  const recentStats = detailQuery.data?.recentStats ?? [];

  useEffect(() => {
    if (!detailQuery.isError) {
      lastErrorKeyRef.current = null;
      return;
    }
    const msg =
      detailQuery.error instanceof Error ? detailQuery.error.message : t.common.loadErrorTitle;
    const key = `${String(effectivePlayerId)}::${msg}`;
    if (lastErrorKeyRef.current !== key) {
      lastErrorKeyRef.current = key;
      showToast({ tone: 'error', title: t.common.loadErrorTitle, message: msg });
    }
  }, [
    detailQuery.error,
    detailQuery.isError,
    effectivePlayerId,
    showToast,
    t.common.loadErrorTitle,
  ]);

  const formatSignedDp = (val: number): string => {
    const text = formatStatNumber(val);
    return val > 0 && text !== '0' ? `+${text}` : text;
  };

  const headerContent =
    detailQuery.data && uiPlayer ? (
      <div className="flex flex-wrap items-center justify-between gap-3 pr-2">
        <div className="flex min-w-0 items-center gap-3">
          <PlayerAvatar
            initials={uiPlayer.initials}
            name={uiPlayer.name}
            seed={uiPlayer.id}
            teamCode={uiPlayer.teamAbbr}
            size="lg"
            highlight
          />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-bold tracking-wider break-words text-foreground uppercase sm:text-xl">
                {uiPlayer.name}
              </h3>
              <PositionBadge position={uiPlayer.position} />
              <RoleBadge role={uiPlayer.role} />
              <AvailabilityBadge status={uiPlayer.status} />
              {detailQuery.data.player.isRetired ? (
                <Badge variant="outline">{t.playerUi.retiredBadge}</Badge>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
              <TeamLogo code={uiPlayer.teamAbbr} name={uiPlayer.teamName} size="sm" />
              <span>
                {uiPlayer.teamName} ({uiPlayer.teamAbbr}) · {String(uiPlayer.age)}{' '}
                {t.common.yearsOld}
              </span>
              {uiPlayer.statusNote ? (
                <span className="text-xs text-muted-foreground">
                  · {localizeDisciplineReason(uiPlayer.statusNote, language)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:flex-col sm:items-end sm:gap-0.5">
          <p className="font-display text-2xl leading-none font-bold text-foreground tabular-nums">
            {formatMillions(uiPlayer.priceMillions)}
          </p>
          <TrendDeltaBadge delta={uiPlayer.priceDeltaMillions} />
        </div>
      </div>
    ) : undefined;

  return (
    <ModalDialog
      open={playerId !== null}
      onClose={onClose}
      contentClassName="max-w-6xl"
      title={uiPlayer ? uiPlayer.name : t.playerUi.detailModalTitle}
      description={uiPlayer ? undefined : t.playerUi.loadingDetail}
      headerContent={headerContent}
    >
      <div className="mb-3 grid gap-2.5 rounded-lg border border-border bg-surface-deep/75 p-2.5 sm:grid-cols-2">
        <label className="flex min-w-0 flex-col gap-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <span>{t.playersPage.selectFranchiseLabel}</span>
          <select
            aria-label={t.playerUi.franchiseSelectAria}
            value={activeTeamId ?? ''}
            onChange={(event) => {
              const nextTeamId = event.target.value;
              setSelectedTeamId(nextTeamId || null);
              setOverridePlayerId(null);
            }}
            className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2.5 text-sm font-medium text-foreground"
          >
            {(teamsQuery.data ?? []).map((team) => (
              <option key={team.id} value={team.id}>
                {team.name} ({team.code})
              </option>
            ))}
          </select>
        </label>

        <label className="flex min-w-0 flex-col gap-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
          <span>{t.playersPage.selectPlayerLabel}</span>
          <select
            aria-label={t.playerUi.playerSelectAria}
            value={
              teamDetailQuery.data?.roster.some((p) => p.id === effectivePlayerId)
                ? (effectivePlayerId ?? '')
                : (teamDetailQuery.data?.roster[0]?.id ?? effectivePlayerId ?? '')
            }
            onChange={(event) => {
              const nextPlayerId = event.target.value;
              if (nextPlayerId) {
                setOverridePlayerId(nextPlayerId);
              }
            }}
            className="h-9 w-full min-w-0 rounded-md border border-border bg-card px-2.5 text-sm font-medium text-foreground"
          >
            {teamDetailQuery.data?.roster.map((rosterPlayer) => (
              <option key={rosterPlayer.id} value={rosterPlayer.id}>
                {rosterPlayer.name} ({rosterPlayer.position} · OVR {rosterPlayer.overallRating})
              </option>
            )) ??
              (uiPlayer ? (
                <option value={uiPlayer.id}>
                  {uiPlayer.name} ({uiPlayer.position})
                </option>
              ) : null)}
          </select>
        </label>
      </div>

      {detailQuery.isLoading ? (
        <div className="space-y-3 py-4">
          <div className="h-20 animate-pulse rounded-md bg-secondary/50" />
          <div className="h-56 animate-pulse rounded-md bg-secondary/40" />
        </div>
      ) : detailQuery.isError ? (
        <p className="py-4 text-sm text-muted-foreground">{t.common.loadErrorDesc}</p>
      ) : detailQuery.data && uiPlayer ? (
        <div className="max-h-[72vh] min-w-0 space-y-3.5 overflow-x-hidden overflow-y-auto overscroll-contain pr-1">
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="grid grid-cols-2 content-center items-center gap-2 rounded-lg border border-border bg-surface-deep/65 px-3 py-3 text-center text-xs sm:grid-cols-4">
              <div>
                <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  OVR
                </p>
                <p className="font-display text-xl font-bold text-primary tabular-nums">
                  {detailQuery.data.player.overallRating}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  {t.playerUi.dpPerGame}
                </p>
                <p className="font-display text-xl font-bold text-foreground tabular-nums">
                  {formatStatNumber(uiPlayer.stats.fpPerGame)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  {t.common.dpTotal}
                </p>
                <p className="font-display text-xl font-bold text-primary tabular-nums">
                  {formatStatNumber(detailQuery.data.player.seasonFantasyPoints)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                  PTS / REB / AST
                </p>
                <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
                  {formatStatNumber(uiPlayer.stats.pts)} / {formatStatNumber(uiPlayer.stats.reb)} /{' '}
                  {formatStatNumber(uiPlayer.stats.ast)}
                </p>
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-border/80 bg-surface-deep/45 p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                  {language === 'es' ? 'Perfil de atributos' : 'Attribute Profile'}
                </span>
                <ViewModeToggle
                  value={attrViewMode}
                  onChange={setAttrViewMode}
                  ariaLabel={language === 'es' ? 'Vista de atributos' : 'Attributes view'}
                  options={[
                    {
                      value: 'radar',
                      label: 'Radar',
                      icon: Hexagon,
                    },
                    {
                      value: 'classic',
                      label: language === 'es' ? 'Clásica' : 'Classic',
                      icon: LayoutGrid,
                    },
                  ]}
                />
              </div>

              {attrViewMode === 'radar' ? (
                <AttributeRadarChart
                  language={language}
                  series={[
                    {
                      name: uiPlayer.name,
                      values: {
                        offense: detailQuery.data.player.offense,
                        defense: detailQuery.data.player.defense,
                        playmaking: detailQuery.data.player.playmaking,
                        rebounding: detailQuery.data.player.rebounding,
                        athleticism: detailQuery.data.player.athleticism,
                        iq: detailQuery.data.player.iq,
                      },
                      strokeClass: 'stroke-primary',
                      fillClass: 'fill-primary/25',
                      dotClass: 'fill-primary',
                    },
                  ]}
                />
              ) : (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {(
                    [
                      [t.playerUi.attrOffense, detailQuery.data.player.offense],
                      [t.playerUi.attrDefense, detailQuery.data.player.defense],
                      [t.playerUi.attrPlaymaking, detailQuery.data.player.playmaking],
                      [t.playerUi.attrRebounding, detailQuery.data.player.rebounding],
                      [t.playerUi.attrAthleticism, detailQuery.data.player.athleticism],
                      [t.playerUi.attrIq, detailQuery.data.player.iq],
                    ] as const
                  ).map(([label, val]) => (
                    <div
                      key={label}
                      className="flex items-center justify-between rounded-md border border-border/80 bg-surface-deep/55 px-3 py-2"
                    >
                      <span className="truncate text-muted-foreground">{label}</span>
                      <span className="font-display text-sm font-bold text-foreground tabular-nums">
                        {val}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div
              role="tablist"
              aria-label={t.playerUi.detailModalTitle}
              className="inline-flex rounded-lg border border-border bg-surface-deep p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'games'}
                onClick={() => {
                  setActiveTab('games');
                }}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-colors',
                  activeTab === 'games'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                )}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{t.playerUi.tabGames}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.25 text-[10px] tabular-nums',
                    activeTab === 'games'
                      ? 'bg-primary-foreground/20 text-primary-foreground'
                      : 'bg-secondary text-muted-foreground',
                  )}
                >
                  {recentStats.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'market'}
                onClick={() => {
                  setActiveTab('market');
                }}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold tracking-wide transition-colors',
                  activeTab === 'market'
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                )}
              >
                <TrendingUp className="h-3.5 w-3.5" />
                <span>{t.playerUi.tabMarket}</span>
              </button>
            </div>

            <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
              {activeTab === 'games'
                ? f(t.playerUi.allSeasonGamesTitle, { count: recentStats.length })
                : t.playerUi.valuationHistoryTitle}
            </p>
          </div>

          {activeTab === 'games' ? (
            recentStats.length === 0 ? (
              <p className="rounded-lg border border-border/70 bg-surface-deep/50 px-3.5 py-3 text-xs text-muted-foreground">
                {t.playerUi.noGamesYet}
              </p>
            ) : (
              <div className="dreamfive-table-scroll max-h-[48vh] overflow-y-auto rounded-lg border border-border">
                <table className="w-full min-w-[820px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 bg-surface-deep text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    <tr className="border-b border-border">
                      <th className="px-3 py-2">{t.common.roundShort}</th>
                      <th className="px-3 py-2">{t.playerUi.opponentCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.minCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.ptsCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.rebCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.astCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.stlCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.blkCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.tdCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.tovCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.pfCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.tfCol}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.ft1Col}</th>
                      <th className="px-2.5 py-2 text-right">{t.playerUi.ft2Col}</th>
                      <th className="px-3 py-2 text-right">{t.playerUi.totalDpCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {recentStats.map((stat) => {
                      const venue = stat.isHome ? 'vs' : '@';
                      const scoreStr =
                        stat.teamScore !== null && stat.opponentScore !== null
                          ? `${String(stat.teamScore)}-${String(stat.opponentScore)}`
                          : '—';
                      const dqLabel = stat.disqualificationReason
                        ? localizeDisqualificationReason(stat.disqualificationReason, language)
                        : t.playerUi.ejectedTag;
                      return (
                        <tr key={stat.matchId} className="transition-colors hover:bg-secondary/40">
                          <td className="px-3 py-1.5 font-medium whitespace-nowrap">
                            <Badge variant="outline">
                              {t.common.roundShort}
                              {stat.roundNumber}
                            </Badge>
                          </td>
                          <td className="px-3 py-1.5 whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-foreground">
                                {venue} {stat.opponentTeamCode}
                              </span>
                              <span className="text-[11px] text-muted-foreground tabular-nums">
                                ({scoreStr})
                              </span>
                              {stat.injured ? (
                                <Badge variant="danger">{t.playerUi.injuryTag}</Badge>
                              ) : null}
                              {stat.ejected || stat.disqualified ? (
                                <Badge variant="warning">{dqLabel}</Badge>
                              ) : null}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.minutes}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.minutes)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div className="font-semibold text-foreground">{stat.pts}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.pts)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div className="font-semibold text-foreground">{stat.reb}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.reb)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div className="font-semibold text-foreground">{stat.ast}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.ast)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.stl}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.stl)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.blk}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.blk)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.td}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatSignedDp(stat.dpBreakdown.td)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.tov}</div>
                            <div className="text-[10px] text-red-400/90">
                              {formatSignedDp(stat.dpBreakdown.tov)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.pf}</div>
                            <div className="text-[10px] text-red-400/90">
                              {formatSignedDp(stat.dpBreakdown.pf)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.tf}</div>
                            <div className="text-[10px] text-red-400/90">
                              {formatSignedDp(stat.dpBreakdown.tf)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.ft1}</div>
                            <div className="text-[10px] text-red-400/90">
                              {formatSignedDp(stat.dpBreakdown.ft1)}
                            </div>
                          </td>
                          <td className="px-2.5 py-1.5 text-right tabular-nums">
                            <div>{stat.ft2}</div>
                            <div className="text-[10px] text-red-400/90">
                              {formatSignedDp(stat.dpBreakdown.ft2)}
                            </div>
                          </td>
                          <td
                            className={cn(
                              'px-3 py-1.5 text-right font-display text-sm font-bold whitespace-nowrap tabular-nums',
                              stat.fantasyPoints < 0 ? 'text-[var(--tone-danger)]' : 'text-primary',
                            )}
                          >
                            {formatStatNumber(stat.fantasyPoints)} {t.common.dp}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <PlayerValuationChart
              currentPriceMillions={detailQuery.data.player.priceMillions}
              recentStats={recentStats}
              marketHistory={detailQuery.data.marketHistory}
            />
          )}
        </div>
      ) : null}
    </ModalDialog>
  );
}
