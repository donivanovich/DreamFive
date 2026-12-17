import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation } from '@tanstack/react-router';
import { ArrowLeftRight, CheckCircle2, LayoutGrid, Scale, Send, UserPlus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import {
  localizeTransferResponseNote,
  type FreeAgentDto,
  type TransferBlockReason,
} from '@dreamfive/shared';

import { PlayerAvatar, PositionBadge, TeamLogo } from '@/components/players/PlayerBadges';
import { dtoToContextTarget, usePlayerContextMenu } from '@/components/players/player-context';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { TradeOfferCard } from '@/components/transfers/TradeOfferCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { ModalDialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast-context';
import { usePersistedViewMode } from '@/components/visuals/use-persisted-view-mode';
import { ViewModeToggle } from '@/components/visuals/ViewModeToggle';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatExactCreditsFromMillions, formatMillions } from '@/lib/formatters';
import { formatTransferLockBadge } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { freeAgentsApi, teamsApi, transfersApi } from '@/services/dreamfive-api';
import { mapTransferOfferDtoToUi } from '@/services/mappers';
import type { Position } from '@/types/fantasy';

const ALL_POSITIONS: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

export function TransfersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { getTriggerProps } = usePlayerContextMenu();
  const { activeLeague } = useDreamFiveState();
  const { language, locale, t, f } = useI18n();
  const leagueId = activeLeague?.id ?? null;
  const location = useLocation();

  const initialQuery = useMemo(() => {
    const params = new URLSearchParams(location.searchStr);
    return {
      offerId: params.get('offerId'),
      offerPlayerId: params.get('offerPlayerId'),
      requestPlayerId: params.get('requestPlayerId'),
      targetTeamId: params.get('targetTeamId'),
    };
  }, [location.searchStr]);
  const [prevSearchStr, setPrevSearchStr] = useState(location.searchStr);
  const highlightedOfferId = initialQuery.offerId;

  const [targetTeamId, setTargetTeamId] = useState<string | null>(initialQuery.targetTeamId);
  const [offeredIds, setOfferedIds] = useState<string[]>(
    initialQuery.offerPlayerId ? [initialQuery.offerPlayerId] : [],
  );
  const [requestedIds, setRequestedIds] = useState<string[]>(
    initialQuery.requestPlayerId ? [initialQuery.requestPlayerId] : [],
  );
  const [cashOffered, setCashOffered] = useState('');
  const [cashRequested, setCashRequested] = useState('');
  const [message, setMessage] = useState('');
  const [activeTab, setActiveTab] = useState<'trades' | 'freeAgents'>('trades');
  const [counteringOffer, setCounteringOffer] = useState<{
    readonly offerId: string;
    readonly counterpartyTeam: string;
  } | null>(null);
  const [faPosFilter, setFaPosFilter] = useState<Position | 'ALL'>('ALL');
  const [faSearch, setFaSearch] = useState('');
  const [faSort, setFaSort] = useState<'ovr' | 'price' | 'age'>('ovr');
  const [signingFa, setSigningFa] = useState<FreeAgentDto | null>(null);
  const [dropPlayerId, setDropPlayerId] = useState<string>('');
  const [offersView, setOffersView] = usePersistedViewMode(
    'dreamfive.transfersOffersView',
    'visual',
    ['visual', 'classic'] as const,
  );
  const isEs = language === 'es';

  if (location.searchStr !== prevSearchStr) {
    setPrevSearchStr(location.searchStr);
    if (initialQuery.offerId) {
      setActiveTab('trades');
    }
    if (initialQuery.targetTeamId) {
      setTargetTeamId(initialQuery.targetTeamId);
    }
    if (initialQuery.offerPlayerId) {
      setOfferedIds([initialQuery.offerPlayerId]);
    }
    if (initialQuery.requestPlayerId) {
      setRequestedIds([initialQuery.requestPlayerId]);
    }
  }

  const teamsQuery = useQuery({
    queryKey: ['league', leagueId, 'teams'],
    queryFn: () => teamsApi.list(leagueId ?? ''),
    enabled: leagueId !== null,
  });

  const userTeamQuery = useQuery({
    queryKey: ['league', leagueId, 'team', activeLeague?.userTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', activeLeague?.userTeamId ?? ''),
    enabled: leagueId !== null && activeLeague?.userTeamId !== undefined,
  });

  const rivalTeams = (teamsQuery.data ?? []).filter((tm) => tm.id !== activeLeague?.userTeamId);
  const resolvedTargetTeamId = targetTeamId ?? rivalTeams[0]?.id ?? null;

  const targetTeamQuery = useQuery({
    queryKey: ['league', leagueId, 'team', resolvedTargetTeamId],
    queryFn: () => teamsApi.detail(leagueId ?? '', resolvedTargetTeamId ?? ''),
    enabled: leagueId !== null && resolvedTargetTeamId !== null,
  });

  const transfersQuery = useQuery({
    queryKey: ['league', leagueId, 'transfers'],
    queryFn: () => transfersApi.list(leagueId ?? ''),
    enabled: leagueId !== null,
  });

  const freeAgentsQuery = useQuery({
    queryKey: ['league', leagueId, 'free-agents', faPosFilter],
    queryFn: () =>
      freeAgentsApi.list(leagueId ?? '', faPosFilter === 'ALL' ? undefined : faPosFilter),
    enabled: leagueId !== null && activeTab === 'freeAgents',
  });

  const invalidateTransferViews = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'transfers'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'chat'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'free-agents'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'team'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'teams'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'lineup'] }),
      queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'alerts'] }),
      queryClient.invalidateQueries({ queryKey: ['leagues'] }),
    ]);
  };

  useEffect(() => {
    if (!highlightedOfferId || activeTab !== 'trades' || transfersQuery.isLoading) {
      return;
    }
    const target = document.getElementById(`trade-offer-${highlightedOfferId}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeTab, highlightedOfferId, transfersQuery.data, transfersQuery.isLoading]);

  const signFreeAgentMutation = useMutation({
    mutationFn: ({
      freeAgentId,
      dropPlayerId: dropId,
    }: {
      readonly freeAgentId: string;
      readonly dropPlayerId: string;
    }) => freeAgentsApi.sign(leagueId ?? '', freeAgentId, { dropPlayerInstanceId: dropId }),
    onSuccess: async (res) => {
      setSigningFa(null);
      setDropPlayerId('');
      await invalidateTransferViews();
      showToast({
        tone: 'success',
        title: isEs ? 'Agente libre fichado' : 'Free agent signed',
        message: isEs
          ? `Has fichado a ${res.signedPlayerName} y liberado a ${res.droppedPlayerName}.`
          : `Signed ${res.signedPlayerName} and waived ${res.droppedPlayerName}.`,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.transfersPage.sendErrFallback,
      });
    },
  });

  const parseCashField = (raw: string) => {
    const trimmed = raw.trim().replace(',', '.');
    if (trimmed === '') return 0;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  };

  const createOfferMutation = useMutation({
    mutationFn: () => {
      const cashOff = Math.round(parseCashField(cashOffered) * 10) / 10;
      const cashReq = Math.round(parseCashField(cashRequested) * 10) / 10;
      const trimmedMessage = message.trim();
      if (counteringOffer) {
        return transfersApi.counter(leagueId ?? '', counteringOffer.offerId, {
          offeredPlayerIds: offeredIds,
          requestedPlayerIds: requestedIds,
          cashOfferedMillions: cashOff,
          cashRequestedMillions: cashReq,
          ...(trimmedMessage ? { note: trimmedMessage } : {}),
        });
      }
      return transfersApi.create(leagueId ?? '', {
        receivingTeamId: resolvedTargetTeamId ?? '',
        offeredPlayerIds: offeredIds,
        requestedPlayerIds: requestedIds,
        cashOfferedMillions: cashOff,
        cashRequestedMillions: cashReq,
        ...(trimmedMessage ? { message: trimmedMessage } : {}),
      });
    },
    onSuccess: async (res) => {
      setCounteringOffer(null);
      setOfferedIds([]);
      setRequestedIds([]);
      setCashOffered('');
      setCashRequested('');
      setMessage('');
      await invalidateTransferViews();
      const tone = res.status === 'REJECTED' ? 'error' : 'success';
      const title =
        res.status === 'ACCEPTED'
          ? t.transfersPage.acceptedToastTitle
          : res.status === 'REJECTED'
            ? t.transfersPage.rejectedToastTitle
            : t.transfersPage.sentToastTitle;
      const localizedNote =
        res.responseNote && res.responseNote.trim().length > 0
          ? localizeTransferResponseNote(res.responseNote, language)
          : null;
      const body =
        localizedNote ??
        (res.status === 'ACCEPTED'
          ? t.transfersPage.tradeAcceptedFallback
          : t.transfersPage.tradeSentFallback);
      showToast({
        tone,
        title,
        message: body,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        title: t.transfersPage.sendErrTitle,
        message: err instanceof Error ? err.message : t.transfersPage.sendErrFallback,
      });
    },
  });

  const acceptMutation = useMutation({
    mutationFn: (vars: { readonly offerId: string; readonly counterpartyTeam: string }) =>
      transfersApi.accept(leagueId ?? '', vars.offerId),
    onSuccess: async (_res, vars) => {
      await invalidateTransferViews();
      const friendlyMsg =
        language === 'es'
          ? `¡Enhorabuena! Has cerrado el traspaso con ${vars.counterpartyTeam}.`
          : `Congratulations! You closed the trade with ${vars.counterpartyTeam}.`;
      showToast({
        tone: 'success',
        title: t.transfersPage.acceptedToastTitle,
        message: friendlyMsg,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.transfersPage.acceptErrFallback,
      });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (offerId: string) => transfersApi.reject(leagueId ?? '', offerId),
    onSuccess: async () => {
      await invalidateTransferViews();
      showToast({
        tone: 'success',
        title: t.transfersPage.rejectedToastTitle,
        message: t.transfersPage.rejectedToastMsg,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.transfersPage.rejectErrFallback,
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (offerId: string) => transfersApi.cancel(leagueId ?? '', offerId),
    onSuccess: async () => {
      await invalidateTransferViews();
      showToast({
        tone: 'success',
        title: t.transfersPage.withdrawnToastTitle,
        message: t.transfersPage.withdrawnToastMsg,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.transfersPage.cancelErrFallback,
      });
    },
  });

  if (!activeLeague) {
    return <NoActiveLeagueCard />;
  }

  const userRoster = userTeamQuery.data?.roster ?? [];
  const targetRoster = targetTeamQuery.data?.roster ?? [];

  const offeredSet = new Set(offeredIds);
  const requestedSet = new Set(requestedIds);

  const offeredPlayers = userRoster.filter((p) => offeredSet.has(p.id));
  const requestedPlayers = targetRoster.filter((p) => requestedSet.has(p.id));

  const offeredPlayersValue = offeredPlayers.reduce((sum, p) => sum + p.priceMillions, 0);
  const requestedPlayersValue = requestedPlayers.reduce((sum, p) => sum + p.priceMillions, 0);
  const cashOut = parseCashField(cashOffered);
  const cashIn = parseCashField(cashRequested);
  const hasInvalidCashOutStep =
    cashOut > 0 &&
    (cashOut + 1e-9 < 0.1 || Math.abs(cashOut * 10 - Math.round(cashOut * 10)) > 1e-4);
  const hasInvalidCashInStep =
    cashIn > 0 && (cashIn + 1e-9 < 0.1 || Math.abs(cashIn * 10 - Math.round(cashIn * 10)) > 1e-4);
  const totalOfferedPackage = offeredPlayersValue + cashOut;
  const totalRequestedPackage = requestedPlayersValue + cashIn;

  const resultingUserRoster = [
    ...userRoster.filter((p) => !offeredSet.has(p.id)),
    ...requestedPlayers,
  ];
  const resultingTargetRoster = [
    ...targetRoster.filter((p) => !requestedSet.has(p.id)),
    ...offeredPlayers,
  ];

  const userMissingPos = ALL_POSITIONS.filter(
    (pos) => !resultingUserRoster.some((p) => p.position === pos),
  );
  const targetMissingPos = ALL_POSITIONS.filter(
    (pos) => !resultingTargetRoster.some((p) => p.position === pos),
  );

  const ruleIssues: string[] = [];
  if (offeredIds.length === 0 || requestedIds.length === 0) {
    ruleIssues.push(t.transfersPage.selectAtLeastOneErr);
  }
  if (offeredIds.length !== requestedIds.length) {
    ruleIssues.push(
      f(t.transfersPage.rosterSizeErr, {
        offered: offeredIds.length,
        requested: requestedIds.length,
      }),
    );
  }
  if (userMissingPos.length > 0) {
    ruleIssues.push(f(t.transfersPage.userPosLossErr, { positions: userMissingPos.join(', ') }));
  }
  if (targetMissingPos.length > 0) {
    ruleIssues.push(
      f(t.transfersPage.targetPosLossErr, { positions: targetMissingPos.join(', ') }),
    );
  }
  if (totalRequestedPackage > 0 && totalOfferedPackage < totalRequestedPackage * 0.5) {
    ruleIssues.push(
      f(t.transfersPage.minValue50Err, {
        offered: formatMillions(totalOfferedPackage),
        required: formatMillions(totalRequestedPackage * 0.5),
      }),
    );
  }
  if (hasInvalidCashOutStep || hasInvalidCashInStep) {
    ruleIssues.push(t.transfersPage.minCashErr);
  }
  if (cashOut > (transfersQuery.data?.userBudgetMillions ?? 0)) {
    ruleIssues.push(t.transfersPage.budgetCashErr);
  }

  const blockedPlayers = transfersQuery.data?.blockedPlayers ?? [];
  const blockedById = new Map(blockedPlayers.map((b) => [b.playerId, b]));
  const selectedBlockedNames = [...offeredPlayers, ...requestedPlayers]
    .filter((p) => blockedById.has(p.id))
    .map((p) => p.name);

  if (selectedBlockedNames.length > 0) {
    ruleIssues.push(
      f(t.transfersPage.lockedSelectionErr, { names: selectedBlockedNames.join(', ') }),
    );
  }

  const offers = (transfersQuery.data?.offers ?? []).map((o) =>
    mapTransferOfferDtoToUi(o, activeLeague.userTeamId, language),
  );
  const incoming = offers.filter((o) => o.bucket === 'incoming');
  const outgoing = offers.filter((o) => o.bucket === 'outgoing');
  const highlightedResolvedOffer = highlightedOfferId
    ? (offers.find((o) => o.id === highlightedOfferId && o.bucket === 'history') ?? null)
    : null;
  const auditHistory = transfersQuery.data?.history ?? [];

  const togglePlayer = (id: string, list: string[], setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  };

  const formatLockTooltip = (remainingMatches: number, reason: TransferBlockReason) =>
    reason === 'RECENT_TRADE_ACQUISITION'
      ? f(t.transfersPage.lockReasonAcquiredTooltip, { count: remainingMatches })
      : f(t.transfersPage.lockReasonRejectedTooltip, { count: remainingMatches });

  const targetTeamCode = targetTeamQuery.data?.team.code ?? rivalTeams[0]?.code ?? 'LAR';
  const targetTeamName = targetTeamQuery.data?.team.name ?? t.transfersPage.rivalFallback;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.transfersPage.title}
        description={t.transfersPage.description}
        actions={
          <Badge variant="primary">
            {f(t.transfersPage.budgetAvailableBadge, {
              budget: formatMillions(transfersQuery.data?.userBudgetMillions ?? 0),
            })}
          </Badge>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('trades');
          }}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
            activeTab === 'trades'
              ? 'border-primary/40 bg-primary/15 text-primary'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          <ArrowLeftRight className="h-4 w-4" />
          {isEs ? 'Traspasos entre equipos' : 'Team-to-Team Trades'}
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveTab('freeAgents');
          }}
          className={cn(
            'inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors',
            activeTab === 'freeAgents'
              ? 'border-primary/40 bg-primary/15 text-primary'
              : 'border-border bg-card text-muted-foreground hover:text-foreground',
          )}
        >
          <UserPlus className="h-4 w-4" />
          {isEs ? 'Agentes libres y waivers' : 'Free Agents & Waivers'}
        </button>
      </div>

      {activeTab === 'freeAgents' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-primary" />
                  {isEs ? 'Mercado de agentes libres' : 'Free Agent Pool'}
                </CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isEs
                    ? 'Ficha jugadores libres para reforzar tu plantilla.'
                    : 'Sign available free agents to strengthen your roster.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['ALL', ...ALL_POSITIONS] as const).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => {
                      setFaPosFilter(pos);
                    }}
                    className={cn(
                      'min-h-[36px] cursor-pointer rounded border px-2.5 py-1 text-xs font-semibold transition-colors',
                      faPosFilter === pos
                        ? 'border-primary/40 bg-primary/15 text-primary'
                        : 'border-border bg-surface-deep text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {pos === 'ALL' ? (isEs ? 'Todos' : 'All') : pos}
                  </button>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={faSearch}
                  onChange={(e) => {
                    setFaSearch(e.target.value);
                  }}
                  placeholder={isEs ? 'Buscar agente libre...' : 'Search free agent...'}
                  className="max-w-xs flex-1"
                />
                <select
                  aria-label={isEs ? 'Ordenar agentes libres' : 'Sort free agents'}
                  value={faSort}
                  onChange={(e) => {
                    setFaSort(e.target.value as 'ovr' | 'price' | 'age');
                  }}
                  className="h-9 rounded-md border border-border bg-surface-deep px-3 text-xs font-medium text-foreground"
                >
                  <option value="ovr">{isEs ? 'Ordenar: Mejor OVR' : 'Sort: Highest OVR'}</option>
                  <option value="price">
                    {isEs ? 'Ordenar: Menor precio' : 'Sort: Lowest price'}
                  </option>
                  <option value="age">{isEs ? 'Ordenar: Más jóvenes' : 'Sort: Youngest'}</option>
                </select>
              </div>
              {(() => {
                const normalizedFaSearch = faSearch.trim().toLowerCase();
                const filteredFreeAgents = [...(freeAgentsQuery.data?.freeAgents ?? [])]
                  .filter(
                    (fa) =>
                      normalizedFaSearch.length === 0 ||
                      fa.name.toLowerCase().includes(normalizedFaSearch),
                  )
                  .sort((a, b) =>
                    faSort === 'price'
                      ? a.priceMillions - b.priceMillions
                      : faSort === 'age'
                        ? a.age - b.age
                        : b.overallRating - a.overallRating,
                  );

                if (freeAgentsQuery.isLoading) {
                  return <LoadingSkeletonCard />;
                }
                if (freeAgentsQuery.isError) {
                  return (
                    <ErrorFallbackCard
                      title={isEs ? 'Error al cargar agentes libres' : 'Could not load free agents'}
                      onRetry={() => {
                        void freeAgentsQuery.refetch();
                      }}
                    />
                  );
                }
                if (filteredFreeAgents.length === 0) {
                  return (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      {isEs
                        ? 'No hay agentes libres disponibles con esos filtros.'
                        : 'No free agents match those filters.'}
                    </p>
                  );
                }
                return (
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredFreeAgents.map((fa) => (
                      <div
                        key={fa.id}
                        className="flex flex-col justify-between gap-2.5 rounded-lg border border-border bg-surface-deep/75 p-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <PositionBadge position={fa.position} />
                              <span className="truncate font-semibold text-foreground">
                                {fa.name}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              OVR {fa.overallRating} · {fa.age} {t.common.yearsOld} · {fa.role}
                            </p>
                          </div>
                          <Badge variant="primary">{formatMillions(fa.priceMillions)}</Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-1 rounded bg-card/70 px-2 py-1.5 text-center text-[10px] sm:grid-cols-6">
                          <span>ATQ {fa.offense}</span>
                          <span>DEF {fa.defense}</span>
                          <span>PAS {fa.playmaking}</span>
                          <span>REB {fa.rebounding}</span>
                          <span>FIS {fa.athleticism}</span>
                          <span>IQ {fa.iq}</span>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={
                            (freeAgentsQuery.data?.userBudgetMillions ?? 0) < fa.priceMillions
                          }
                          onClick={() => {
                            setSigningFa(fa);
                            const samePos = userRoster.find((p) => p.position === fa.position);
                            setDropPlayerId(samePos?.id ?? userRoster[0]?.id ?? '');
                          }}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {isEs ? 'Fichar jugador' : 'Sign player'}
                        </Button>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {(freeAgentsQuery.data?.recentClaims.length ?? 0) > 0 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle>
                  {isEs ? 'Movimientos recientes de waivers' : 'Recent Waiver Claims'}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5 text-xs">
                {(freeAgentsQuery.data?.recentClaims ?? []).map((claim) => (
                  <div
                    key={claim.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-surface-deep/70 px-3 py-2"
                  >
                    <span>
                      <span className="font-semibold text-primary">
                        {claim.freeAgentName} ({claim.freeAgentPosition})
                      </span>{' '}
                      · <span className="text-muted-foreground">{claim.status}</span>
                    </span>
                    <Badge variant="outline">{formatMillions(claim.bidMillions)}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <ModalDialog
            open={signingFa !== null}
            onClose={() => {
              setSigningFa(null);
            }}
            title={
              signingFa
                ? isEs
                  ? `Fichar a ${signingFa.name} (${signingFa.position})`
                  : `Sign ${signingFa.name} (${signingFa.position})`
                : ''
            }
            description={
              signingFa
                ? isEs
                  ? `Coste: ${formatMillions(signingFa.priceMillions)}. Elige qué jugador de tu plantilla actual liberarás al mercado.`
                  : `Cost: ${formatMillions(signingFa.priceMillions)}. Choose which player on your roster to waive.`
                : ''
            }
          >
            {signingFa ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="drop-player-select" className="text-xs font-semibold uppercase">
                    {isEs ? 'Jugador a liberar' : 'Player to waive'}
                  </label>
                  <select
                    id="drop-player-select"
                    value={dropPlayerId}
                    onChange={(e) => {
                      setDropPlayerId(e.target.value);
                    }}
                    className="h-9 w-full rounded-md border border-border bg-surface-deep px-3 text-sm text-foreground"
                  >
                    {userRoster.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.position} · {p.name} (OVR {p.overallRating} ·{' '}
                        {formatMillions(p.priceMillions)})
                      </option>
                    ))}
                  </select>
                </div>
                {(() => {
                  const dropCandidate = userRoster.find((p) => p.id === dropPlayerId);
                  if (!dropCandidate) return null;
                  const rows = [
                    ['OVR', signingFa.overallRating, dropCandidate.overallRating],
                    [isEs ? 'Ataque' : 'Offense', signingFa.offense, dropCandidate.offense],
                    [isEs ? 'Defensa' : 'Defense', signingFa.defense, dropCandidate.defense],
                    [
                      isEs ? 'Dirección' : 'Playmaking',
                      signingFa.playmaking,
                      dropCandidate.playmaking,
                    ],
                    [
                      isEs ? 'Rebote' : 'Rebounding',
                      signingFa.rebounding,
                      dropCandidate.rebounding,
                    ],
                    [
                      isEs ? 'Físico' : 'Athleticism',
                      signingFa.athleticism,
                      dropCandidate.athleticism,
                    ],
                    ['IQ', signingFa.iq, dropCandidate.iq],
                  ] as const;
                  return (
                    <div className="space-y-1 rounded-lg border border-border bg-surface-deep/70 p-2.5 text-xs">
                      <div className="grid grid-cols-3 border-b border-border/60 pb-1 text-[10px] font-semibold text-muted-foreground uppercase">
                        <span className="truncate text-primary">{signingFa.name}</span>
                        <span className="text-center">{isEs ? 'Comparativa' : 'Compare'}</span>
                        <span className="truncate text-right">{dropCandidate.name}</span>
                      </div>
                      {rows.map(([label, incomingVal, outgoingVal]) => (
                        <div
                          key={label}
                          className="grid grid-cols-3 items-center py-0.5 text-[11px]"
                        >
                          <span
                            className={cn(
                              'font-mono tabular-nums',
                              incomingVal > outgoingVal
                                ? 'font-bold text-[var(--tone-success)]'
                                : 'text-foreground',
                            )}
                          >
                            {incomingVal}
                          </span>
                          <span className="text-center text-muted-foreground">{label}</span>
                          <span
                            className={cn(
                              'text-right font-mono tabular-nums',
                              outgoingVal > incomingVal
                                ? 'font-bold text-amber-400'
                                : 'text-foreground',
                            )}
                          >
                            {outgoingVal}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
                <div className="flex justify-end gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSigningFa(null);
                    }}
                  >
                    {t.common.cancel}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!dropPlayerId || signFreeAgentMutation.isPending}
                    onClick={() => {
                      signFreeAgentMutation.mutate({
                        freeAgentId: signingFa.id,
                        dropPlayerId,
                      });
                    }}
                  >
                    {isEs ? 'Confirmar fichaje' : 'Confirm signing'}
                  </Button>
                </div>
              </div>
            ) : null}
          </ModalDialog>
        </div>
      ) : (
        <>
          {counteringOffer ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/50 bg-primary/10 px-3.5 py-2.5 text-xs">
              <span>
                <span className="font-semibold text-primary">
                  {isEs ? 'Modo contraoferta:' : 'Counteroffer mode:'}
                </span>{' '}
                {isEs
                  ? `Ajusta jugadores o dinero para responder a ${counteringOffer.counterpartyTeam}.`
                  : `Adjust players or cash to counter ${counteringOffer.counterpartyTeam}.`}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCounteringOffer(null);
                }}
              >
                <X className="h-3.5 w-3.5" />
                {isEs ? 'Salir de contraoferta' : 'Cancel counter'}
              </Button>
            </div>
          ) : null}

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 pb-3">
              <div className="min-w-0">
                <CardTitle className="flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-primary" />
                  {t.transfersPage.constructorTitle}
                </CardTitle>
              </div>
              <select
                aria-label={t.transfersPage.targetSelectAria}
                disabled={counteringOffer !== null}
                value={resolvedTargetTeamId ?? ''}
                onChange={(e) => {
                  setTargetTeamId(e.target.value);
                  setRequestedIds([]);
                }}
                className="h-9 w-full max-w-full min-w-0 rounded-md border border-border bg-surface-deep px-3 text-sm text-foreground disabled:opacity-60 sm:w-auto"
              >
                {rivalTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name} ({team.code}) ·{' '}
                    {team.isCpuControlled ? t.common.cpuShort : team.managerUsername}
                  </option>
                ))}
              </select>
            </CardHeader>

            <CardContent className="space-y-4">
              {userTeamQuery.isLoading || targetTeamQuery.isLoading ? (
                <LoadingSkeletonCard />
              ) : (
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="min-w-0 space-y-2 rounded-lg border border-border bg-surface-deep/75 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <TeamLogo
                          code={activeLeague.userTeamCode}
                          name={activeLeague.userTeamName}
                          size="sm"
                        />
                        <p className="text-xs font-semibold tracking-wider text-foreground uppercase">
                          {f(t.transfersPage.yourSquadOfferTitle, { count: offeredIds.length })}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-primary tabular-nums">
                        {formatMillions(offeredPlayersValue)}
                      </span>
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {userRoster.map((player) => {
                        const selected = offeredSet.has(player.id);
                        const blockedInfo = blockedById.get(player.id);
                        return (
                          <button
                            key={player.id}
                            type="button"
                            disabled={blockedInfo !== undefined}
                            title={
                              blockedInfo
                                ? formatLockTooltip(
                                    blockedInfo.remainingMatches,
                                    blockedInfo.reason,
                                  )
                                : undefined
                            }
                            {...getTriggerProps(dtoToContextTarget(player))}
                            onClick={() => {
                              togglePlayer(player.id, offeredIds, setOfferedIds);
                            }}
                            className={
                              blockedInfo
                                ? 'flex w-full cursor-not-allowed items-center justify-between gap-2 rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-left text-xs opacity-75'
                                : selected
                                  ? 'flex w-full cursor-pointer items-center justify-between gap-2 rounded border border-primary bg-primary/15 px-2.5 py-1.5 text-left text-xs'
                                  : 'flex w-full cursor-pointer items-center justify-between gap-2 rounded border border-border/60 bg-card/65 px-2.5 py-1.5 text-left text-xs hover:border-border'
                            }
                          >
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
                              <PlayerAvatar
                                initials={player.initials}
                                name={player.name}
                                seed={player.id}
                                teamCode={player.teamCode}
                                size="sm"
                              />
                              <PositionBadge position={player.position} />
                              <span className="truncate font-medium text-foreground">
                                {player.name}
                              </span>
                              {blockedInfo ? (
                                <Badge variant="warning" className="shrink-0">
                                  {formatTransferLockBadge(
                                    blockedInfo.remainingMatches,
                                    blockedInfo.reason,
                                    language,
                                  )}
                                </Badge>
                              ) : null}
                            </div>
                            <span className="shrink-0 font-semibold text-muted-foreground tabular-nums">
                              {formatMillions(player.priceMillions)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="min-w-0 space-y-2 rounded-lg border border-border bg-surface-deep/75 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <TeamLogo code={targetTeamCode} name={targetTeamName} size="sm" />
                        <p className="truncate text-xs font-semibold tracking-wider text-foreground uppercase">
                          {f(t.transfersPage.targetSquadRequestTitle, {
                            teamName: targetTeamName,
                            count: requestedIds.length,
                          })}
                        </p>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-primary tabular-nums">
                        {formatMillions(requestedPlayersValue)}
                      </span>
                    </div>
                    <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                      {targetRoster.map((player) => {
                        const selected = requestedSet.has(player.id);
                        const blockedInfo = blockedById.get(player.id);
                        return (
                          <button
                            key={player.id}
                            type="button"
                            disabled={blockedInfo !== undefined}
                            title={
                              blockedInfo
                                ? formatLockTooltip(
                                    blockedInfo.remainingMatches,
                                    blockedInfo.reason,
                                  )
                                : undefined
                            }
                            {...getTriggerProps(dtoToContextTarget(player))}
                            onClick={() => {
                              togglePlayer(player.id, requestedIds, setRequestedIds);
                            }}
                            className={
                              blockedInfo
                                ? 'flex w-full cursor-not-allowed items-center justify-between gap-2 rounded border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-left text-xs opacity-75'
                                : selected
                                  ? 'flex w-full cursor-pointer items-center justify-between gap-2 rounded border border-primary bg-primary/15 px-2.5 py-1.5 text-left text-xs'
                                  : 'flex w-full cursor-pointer items-center justify-between gap-2 rounded border border-border/60 bg-card/65 px-2.5 py-1.5 text-left text-xs hover:border-border'
                            }
                          >
                            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
                              <PlayerAvatar
                                initials={player.initials}
                                name={player.name}
                                seed={player.id}
                                teamCode={player.teamCode}
                                size="sm"
                              />
                              <PositionBadge position={player.position} />
                              <span className="truncate font-medium text-foreground">
                                {player.name}
                              </span>
                              {blockedInfo ? (
                                <Badge variant="warning" className="shrink-0">
                                  {formatTransferLockBadge(
                                    blockedInfo.remainingMatches,
                                    blockedInfo.reason,
                                    language,
                                  )}
                                </Badge>
                              ) : null}
                            </div>
                            <span className="shrink-0 font-semibold text-muted-foreground tabular-nums">
                              {formatMillions(player.priceMillions)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3">
                <div className="space-y-1">
                  <label
                    htmlFor="cash-offered"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    {t.transfersPage.cashOfferedLabel}
                  </label>
                  <Input
                    id="cash-offered"
                    type="number"
                    min={0}
                    step={0.1}
                    placeholder={t.transfersPage.cashPlaceholder}
                    value={cashOffered}
                    onChange={(e) => {
                      setCashOffered(e.target.value);
                    }}
                  />
                  {cashOut > 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      {formatMillions(cashOut)} ·{' '}
                      {formatExactCreditsFromMillions(cashOut, locale, t.common.creditsShort)}
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="cash-requested"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    {t.transfersPage.cashRequestedLabel}
                  </label>
                  <Input
                    id="cash-requested"
                    type="number"
                    min={0}
                    step={0.1}
                    placeholder={t.transfersPage.cashPlaceholder}
                    value={cashRequested}
                    onChange={(e) => {
                      setCashRequested(e.target.value);
                    }}
                  />
                  {cashIn > 0 ? (
                    <p className="text-[11px] text-muted-foreground">
                      {formatMillions(cashIn)} ·{' '}
                      {formatExactCreditsFromMillions(cashIn, locale, t.common.creditsShort)}
                    </p>
                  ) : null}
                </div>
                <div className="col-span-2 space-y-1 md:col-span-1">
                  <label
                    htmlFor="trade-message"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    {t.transfersPage.noteLabel}
                  </label>
                  <Input
                    id="trade-message"
                    placeholder={t.transfersPage.notePlaceholder}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                    }}
                  />
                </div>
              </div>

              {totalOfferedPackage > 0 || totalRequestedPackage > 0 ? (
                <div className="space-y-1.5 rounded-lg border border-border bg-surface-deep/65 p-3 text-xs">
                  {(() => {
                    const ratio =
                      totalRequestedPackage > 0
                        ? Math.round((totalOfferedPackage / totalRequestedPackage) * 100)
                        : 100;
                    const delta = totalOfferedPackage - totalRequestedPackage;
                    const barPct = Math.min(100, Math.max(6, Math.round((ratio / 150) * 100)));
                    const barColor =
                      ratio < 50 ? 'bg-red-500' : ratio < 85 ? 'bg-amber-500' : 'bg-emerald-500';
                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            {isEs ? 'Balance de valor del traspaso' : 'Trade Value Balance'}
                          </span>
                          <span className="font-mono text-[11px] tabular-nums">
                            {formatMillions(totalOfferedPackage)} vs{' '}
                            {formatMillions(totalRequestedPackage)} ({ratio}% ·{' '}
                            {delta >= 0 ? '+' : ''}
                            {formatMillions(delta)})
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className={cn('h-full rounded-full transition-all', barColor)}
                            style={{ width: `${String(barPct)}%` }}
                          />
                        </div>
                      </>
                    );
                  })()}
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-deep/80 p-3 text-xs">
                <div className="min-w-0 space-y-1">
                  {ruleIssues.length === 0 ? (
                    <p className="flex items-center gap-1.5 font-medium text-[var(--tone-success)]">
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span>
                        {f(t.transfersPage.validPackageMsg, {
                          offered: formatMillions(totalOfferedPackage),
                          requested: formatMillions(totalRequestedPackage),
                        })}
                      </span>
                    </p>
                  ) : null}
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  disabled={
                    offeredIds.length === 0 ||
                    requestedIds.length === 0 ||
                    createOfferMutation.isPending
                  }
                  onClick={() => {
                    if (ruleIssues.length > 0) {
                      showToast({
                        tone: 'warning',
                        title: t.transfersPage.sendErrTitle,
                        message: ruleIssues.join(' · '),
                      });
                      return;
                    }
                    createOfferMutation.mutate();
                  }}
                >
                  <Send className="h-3.5 w-3.5" />
                  {createOfferMutation.isPending
                    ? t.transfersPage.processingBtn
                    : counteringOffer
                      ? isEs
                        ? 'Enviar contraoferta'
                        : 'Send counteroffer'
                      : t.transfersPage.sendProposalBtn}
                </Button>
              </div>
            </CardContent>
          </Card>

          {transfersQuery.isError ? (
            <ErrorFallbackCard
              title={t.transfersPage.loadError}
              description={
                transfersQuery.error instanceof Error
                  ? transfersQuery.error.message
                  : t.common.loadErrorDesc
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ViewModeToggle
                  value={offersView}
                  onChange={setOffersView}
                  ariaLabel={isEs ? 'Vista de ofertas' : 'Offers view'}
                  options={[
                    {
                      value: 'visual',
                      label: isEs ? 'Balanza visual' : 'Visual Scale',
                      icon: Scale,
                    },
                    { value: 'classic', label: isEs ? 'Clásica' : 'Classic', icon: LayoutGrid },
                  ]}
                />
              </div>
              {highlightedResolvedOffer ? (
                <div
                  id={`trade-offer-${highlightedResolvedOffer.id}`}
                  className="rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background"
                >
                  <TradeOfferCard
                    offer={highlightedResolvedOffer}
                    resolvedStatus={highlightedResolvedOffer.status}
                    showVisualScale={offersView === 'visual'}
                  />
                </div>
              ) : null}
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="min-w-0 space-y-3">
                  <h2 className="font-display text-lg font-bold tracking-wider text-foreground uppercase">
                    {f(t.transfersPage.incomingTitle, { count: incoming.length })}
                  </h2>
                  {incoming.length === 0 ? (
                    <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
                      {t.transfersPage.noIncoming}
                    </p>
                  ) : (
                    incoming.map((offer) => (
                      <div
                        key={offer.id}
                        id={`trade-offer-${offer.id}`}
                        className={cn(
                          highlightedOfferId === offer.id &&
                            'rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background',
                        )}
                      >
                        <TradeOfferCard
                          offer={offer}
                          resolvedStatus={offer.status}
                          showVisualScale={offersView === 'visual'}
                          busy={acceptMutation.isPending || rejectMutation.isPending}
                          onAccept={() => {
                            acceptMutation.mutate({
                              offerId: offer.id,
                              counterpartyTeam: offer.counterpartyTeam,
                            });
                          }}
                          onReject={() => {
                            rejectMutation.mutate(offer.id);
                          }}
                          onCounter={() => {
                            if (offer.counterpartyTeamId) {
                              setTargetTeamId(offer.counterpartyTeamId);
                            }
                            setOfferedIds(offer.offeredPlayers.map((p) => p.id));
                            setRequestedIds(offer.requestedPlayers.map((p) => p.id));
                            setCashOffered(
                              offer.cashOfferedMillions > 0
                                ? String(offer.cashOfferedMillions)
                                : '',
                            );
                            setCashRequested(
                              offer.cashRequestedMillions > 0
                                ? String(offer.cashRequestedMillions)
                                : '',
                            );
                            setCounteringOffer({
                              offerId: offer.id,
                              counterpartyTeam: offer.counterpartyTeam,
                            });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>

                <div className="min-w-0 space-y-3">
                  <h2 className="font-display text-lg font-bold tracking-wider text-foreground uppercase">
                    {f(t.transfersPage.outgoingTitle, { count: outgoing.length })}
                  </h2>
                  {outgoing.length === 0 ? (
                    <p className="rounded-lg border border-border bg-card p-4 text-sm text-muted-foreground">
                      {t.transfersPage.noOutgoing}
                    </p>
                  ) : (
                    outgoing.map((offer) => (
                      <div
                        key={offer.id}
                        id={`trade-offer-${offer.id}`}
                        className={cn(
                          highlightedOfferId === offer.id &&
                            'rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background',
                        )}
                      >
                        <TradeOfferCard
                          offer={offer}
                          resolvedStatus={offer.status}
                          showVisualScale={offersView === 'visual'}
                          busy={cancelMutation.isPending}
                          onWithdraw={() => {
                            cancelMutation.mutate(offer.id);
                          }}
                        />
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle>
                {f(t.transfersPage.historyTitle, { count: auditHistory.length })}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {auditHistory.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {f(t.transfersPage.noHistory, { leagueName: activeLeague.name })}
                </p>
              ) : (
                auditHistory.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-1.5 rounded-md border border-border/80 bg-surface-deep/75 px-2.5 py-2 text-xs sm:px-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <TeamLogo code={item.fromTeamCode} name={item.fromTeamName} size="sm" />
                        <span className="truncate font-semibold text-foreground sm:hidden">
                          {item.fromTeamCode}
                        </span>
                        <span className="hidden truncate font-semibold text-foreground sm:inline">
                          {item.fromTeamName}
                        </span>
                        <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-primary" />
                        <span className="truncate font-semibold text-foreground sm:hidden">
                          {item.toTeamCode}
                        </span>
                        <span className="hidden truncate font-semibold text-foreground sm:inline">
                          {item.toTeamName}
                        </span>
                        <TeamLogo code={item.toTeamCode} name={item.toTeamName} size="sm" />
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {Math.abs(item.cashTransferredNet) >= 0.05 ? (
                          <Badge variant="primary" className="text-[10px]">
                            {formatMillions(Math.abs(item.cashTransferredNet))}
                          </Badge>
                        ) : null}
                        <span className="text-[10px] text-muted-foreground tabular-nums sm:text-[11px]">
                          {new Date(item.executedAt).toLocaleString(locale, {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      {item.movedPlayers.map((p) => (
                        <Badge
                          key={p.id}
                          variant="outline"
                          {...getTriggerProps({
                            id: p.id,
                            name: p.name,
                            position: p.position,
                            role: p.role,
                            priceMillions: p.priceMillions,
                          })}
                          className="cursor-pointer hover:border-primary/50"
                        >
                          {p.name} ({p.position})
                        </Badge>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
