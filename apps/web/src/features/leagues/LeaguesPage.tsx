import type { LeagueRulesConfig } from '@dreamfive/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart2,
  Check,
  Crown,
  LayoutGrid,
  LogOut,
  MailPlus,
  Plus,
  RefreshCw,
  Settings2,
  Trophy,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';

import { LeagueCard } from '@/components/leagues/LeagueCard';
import { TeamLogo, UserAvatar } from '@/components/players/PlayerBadges';
import { EmptyState } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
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
import { formatStatNumber } from '@/lib/formatters';
import { translateInvitationStatus, translateLeagueRole } from '@/lib/i18n';
import { invitationsApi, leaguesApi, seasonsApi } from '@/services/dreamfive-api';

export function LeaguesPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const {
    user,
    leagues,
    isLeaguesLoading,
    activeLeague,
    setActiveLeagueId,
    refreshSession,
    isSimulationAdmin,
  } = useDreamFiveState();
  const { language, t, f } = useI18n();
  const isEs = language === 'es';

  const [createOpen, setCreateOpen] = useState(false);
  const [leagueName, setLeagueName] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteTag, setInviteTag] = useState('');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesDraft, setRulesDraft] = useState<Partial<LeagueRulesConfig>>({});
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [successorUserId, setSuccessorUserId] = useState<string>('');
  const [memberAction, setMemberAction] = useState<{
    readonly type: 'kick' | 'transfer';
    readonly userId: string;
    readonly username: string;
  } | null>(null);
  const [membersView, setMembersView] = usePersistedViewMode<'visual' | 'cards'>(
    'dreamfive.leaguesMembersView',
    'visual',
    ['visual', 'cards'],
  );

  const hasActivePresidency = leagues.some(
    (l) => l.userRole === 'PRESIDENT' && l.status === 'ACTIVE',
  );

  const pendingInvitationsQuery = useQuery({
    queryKey: ['invitations', 'pending'],
    queryFn: () => invitationsApi.listPending(),
  });

  const activeLeagueDetailQuery = useQuery({
    queryKey: ['league', activeLeague?.id, 'detail'],
    queryFn: () => leaguesApi.detail(activeLeague?.id ?? ''),
    enabled: activeLeague !== null,
  });

  const leagueInvitationsQuery = useQuery({
    queryKey: ['league', activeLeague?.id, 'invitations'],
    queryFn: () => invitationsApi.listByLeague(activeLeague?.id ?? ''),
    enabled: activeLeague !== null && activeLeague.userRole === 'PRESIDENT',
  });

  const createLeagueMutation = useMutation({
    mutationFn: () =>
      leaguesApi.create({
        name: leagueName.trim(),
        marketMode: 'LEAGUE_ISOLATED',
      }),
    onSuccess: async (res) => {
      setLeagueName('');
      setCreateOpen(false);
      await refreshSession();
      setActiveLeagueId(res.leagueId);
      const baseMessage = f(t.leagues.createdToast, {
        teamName: res.summary.userTeamName,
        code: res.assignedTeamCode,
      });
      showToast({
        tone: 'success',
        message: res.summary.catchUpProgress?.inProgress
          ? language === 'es'
            ? `${baseMessage} Simulando jornadas hasta hoy en segundo plano: ya puedes navegar libremente.`
            : `${baseMessage} Simulating past rounds in the background — you can browse freely.`
          : baseMessage,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.leagues.createErr,
      });
    },
  });

  const acceptInviteMutation = useMutation({
    mutationFn: (invitationId: string) => invitationsApi.accept(invitationId),
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['invitations', 'pending'] });
      await refreshSession();
      setActiveLeagueId(res.leagueId);
      showToast({
        tone: 'success',
        message: f(t.leagues.acceptedToast, {
          teamName: res.assignedTeamName ?? t.leagues.cpuTeamFallback,
          dp: Math.round(res.inheritedPoints ?? 0),
        }),
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.leagues.acceptErr,
      });
    },
  });

  const rejectInviteMutation = useMutation({
    mutationFn: (invitationId: string) => invitationsApi.reject(invitationId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['invitations', 'pending'] });
      showToast({ tone: 'success', message: t.leagues.rejectedToast });
    },
  });

  const sendInviteMutation = useMutation({
    mutationFn: (tag: string) => invitationsApi.inviteByTag(activeLeague?.id ?? '', tag),
    onSuccess: async (inv) => {
      setInviteTag('');
      await queryClient.invalidateQueries({
        queryKey: ['league', activeLeague?.id, 'invitations'],
      });
      showToast({
        tone: 'success',
        message: f(t.leagues.inviteSentToast, { tag: inv.invitedTag }),
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.leagues.inviteErr,
      });
    },
  });

  const advanceSeasonMutation = useMutation({
    mutationFn: () => seasonsApi.advance(activeLeague?.id ?? ''),
    onSuccess: async () => {
      await refreshSession();
      await queryClient.invalidateQueries({ queryKey: ['league', activeLeague?.id] });
      showToast({
        tone: 'success',
        message: t.leagues.seasonAdvancedToast,
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.leagues.seasonAdvanceErr,
      });
    },
  });

  const updateRulesMutation = useMutation({
    mutationFn: (payload: Partial<LeagueRulesConfig>) =>
      leaguesApi.updateRules(activeLeague?.id ?? '', payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['league', activeLeague?.id, 'detail'] });
      setRulesDraft({});
      showToast({
        tone: 'success',
        message: isEs ? 'Reglas de la liga actualizadas.' : 'League rules updated.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.common.loadErrorTitle,
      });
    },
  });

  const leaveLeagueMutation = useMutation({
    mutationFn: () => leaguesApi.leave(activeLeague?.id ?? '', successorUserId || undefined),
    onSuccess: async () => {
      setLeaveOpen(false);
      setSuccessorUserId('');
      await refreshSession();
      showToast({
        tone: 'success',
        message: isEs ? 'Has abandonado la liga.' : 'You left the league.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.common.loadErrorTitle,
      });
    },
  });

  const kickMemberMutation = useMutation({
    mutationFn: (userId: string) => leaguesApi.kickMember(activeLeague?.id ?? '', userId),
    onSuccess: async () => {
      setMemberAction(null);
      await queryClient.invalidateQueries({ queryKey: ['league', activeLeague?.id, 'detail'] });
      await refreshSession();
      showToast({
        tone: 'success',
        message: isEs
          ? 'Mánager expulsado; su equipo pasa a control de CPU.'
          : 'Manager removed; their franchise is now CPU-controlled.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.common.loadErrorTitle,
      });
    },
  });

  const transferPresidencyMutation = useMutation({
    mutationFn: (newPresidentUserId: string) =>
      leaguesApi.transferPresidency(activeLeague?.id ?? '', newPresidentUserId),
    onSuccess: async () => {
      setMemberAction(null);
      await queryClient.invalidateQueries({ queryKey: ['league', activeLeague?.id, 'detail'] });
      await refreshSession();
      showToast({
        tone: 'success',
        message: isEs ? 'Presidencia transferida correctamente.' : 'Presidency transferred.',
      });
    },
    onError: (err) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.common.loadErrorTitle,
      });
    },
  });

  const handleCreateSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (leagueName.trim().length < 3) {
      return;
    }
    createLeagueMutation.mutate();
  };

  const handleInviteSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const digits = inviteTag.replace(/\D/g, '').slice(0, 6);
    if (digits.length !== 6) {
      showToast({ tone: 'error', message: t.leagues.exactTagHint });
      return;
    }
    sendInviteMutation.mutate(`#${digits}`);
  };

  const pendingInvitations = pendingInvitationsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.leagues.title}
        description={t.leagues.description}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeLeague?.userRole === 'PRESIDENT' ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setInviteOpen(true);
                }}
              >
                <MailPlus className="h-4 w-4" />
                {t.leagues.inviteByTagBtn}
              </Button>
            ) : null}
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (hasActivePresidency) {
                  showToast({
                    tone: 'error',
                    title: t.leagues.presidencyTooltip,
                    message: t.leagues.presidencyLimitNotice,
                  });
                  return;
                }
                setCreateOpen(true);
              }}
              title={hasActivePresidency ? t.leagues.presidencyTooltip : t.leagues.createTooltip}
            >
              <Plus className="h-4 w-4" />
              {t.leagues.createLeagueBtn}
            </Button>
          </div>
        }
      />

      {pendingInvitations.length > 0 ? (
        <Card className="border-primary/40">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <UserPlus className="h-4 w-4 text-primary" />
              {t.leagues.pendingInvitesTitle} ({pendingInvitations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-surface-deep/80 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-display text-base font-bold tracking-wider text-foreground uppercase">
                      {inv.leagueName}
                    </p>
                    <Badge variant="warning">
                      {translateInvitationStatus(inv.status, language)}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {f(t.leagues.invitedBy, {
                      name: inv.invitedByUsername,
                      tag: inv.invitedTag,
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={acceptInviteMutation.isPending}
                    onClick={() => {
                      acceptInviteMutation.mutate(inv.id);
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t.leagues.acceptAssignBtn}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={rejectInviteMutation.isPending}
                    onClick={() => {
                      rejectInviteMutation.mutate(inv.id);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                    {t.leagues.rejectInviteBtn}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {isLeaguesLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <LoadingSkeletonCard />
          <LoadingSkeletonCard />
        </div>
      ) : leagues.length === 0 ? (
        <EmptyState
          title={t.leagues.emptyTitle}
          description={t.leagues.emptyDesc}
          actionLabel={t.leagues.emptyAction}
          onAction={() => {
            if (hasActivePresidency) {
              showToast({
                tone: 'error',
                title: t.leagues.presidencyTooltip,
                message: t.leagues.presidencyLimitNotice,
              });
              return;
            }
            setCreateOpen(true);
          }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {leagues.map((league) => (
            <LeagueCard
              key={league.id}
              league={league}
              isActive={activeLeague?.id === league.id}
              onSelect={setActiveLeagueId}
              onManage={(item) => {
                setActiveLeagueId(item.id);
                if (item.userRole === 'PRESIDENT') {
                  setInviteOpen(true);
                }
              }}
            />
          ))}
        </div>
      )}

      {activeLeague ? (
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-primary" />
                {f(t.leagues.leagueDetailTitle, { leagueName: activeLeague.name })}
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeLeague.participantsCount}/{activeLeague.maxParticipants}{' '}
                {t.leagues.humanParticipants}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ViewModeToggle
                ariaLabel={isEs ? 'Vista de miembros' : 'Members view mode'}
                value={membersView}
                onChange={setMembersView}
                options={[
                  {
                    value: 'visual',
                    label: isEs ? 'Visual' : 'Visual',
                    icon: BarChart2,
                    testId: 'leagues-members-visual',
                  },
                  {
                    value: 'cards',
                    label: isEs ? 'Tarjetas' : 'Cards',
                    icon: LayoutGrid,
                    testId: 'leagues-members-cards',
                  },
                ]}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setRulesOpen((prev) => !prev);
                }}
              >
                <Settings2 className="h-3.5 w-3.5" />
                {isEs ? 'Reglas' : 'Rules'}
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  const others = (activeLeagueDetailQuery.data?.members ?? []).filter(
                    (m) => m.userId !== user?.id,
                  );
                  setSuccessorUserId(others[0]?.userId ?? '');
                  setLeaveOpen(true);
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                {isEs ? 'Salir' : 'Leave'}
              </Button>
              {isSimulationAdmin && activeLeague.currentRoundNumber >= activeLeague.totalRounds ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={advanceSeasonMutation.isPending}
                  onClick={() => {
                    advanceSeasonMutation.mutate();
                  }}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t.leagues.startNextSeasonBtn}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeLeagueDetailQuery.isError ? (
              <ErrorFallbackCard
                title={t.leagues.detailError}
                description={
                  activeLeagueDetailQuery.error instanceof Error
                    ? activeLeagueDetailQuery.error.message
                    : t.common.loadErrorDesc
                }
              />
            ) : membersView === 'visual' ? (
              (() => {
                const sortedMembers = [...(activeLeagueDetailQuery.data?.members ?? [])].sort(
                  (a, b) => a.rank - b.rank,
                );
                const maxMemberDp = Math.max(
                  1,
                  ...sortedMembers.map((m) => Math.max(0, m.fantasyPoints)),
                );
                return (
                  <div data-testid="leagues-members-ladder" className="space-y-2">
                    {sortedMembers.map((member) => {
                      const barPct = Math.max(
                        6,
                        Math.round((Math.max(0, member.fantasyPoints) / maxMemberDp) * 100),
                      );
                      const isSelf = member.userId === user?.id;
                      return (
                        <div
                          key={member.userId}
                          className={`rounded-lg border px-3 py-2.5 text-xs ${
                            isSelf
                              ? 'border-primary/45 bg-primary/10'
                              : 'border-border bg-surface-deep/75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="w-6 shrink-0 font-display text-sm font-bold text-primary tabular-nums">
                                #{member.rank}
                              </span>
                              <UserAvatar
                                initials={member.initials}
                                username={member.username}
                                avatarUrl={member.avatarUrl ?? null}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-semibold text-foreground">
                                    {member.username}
                                  </span>
                                  <span className="text-[11px] text-muted-foreground">
                                    {member.tag}
                                  </span>
                                  <Badge
                                    variant={member.role === 'PRESIDENT' ? 'primary' : 'outline'}
                                  >
                                    {member.role === 'PRESIDENT' ? (
                                      <Crown className="h-3 w-3" />
                                    ) : null}
                                    {translateLeagueRole(member.role, language)}
                                  </Badge>
                                </div>
                                <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                                  <TeamLogo
                                    code={member.teamCode}
                                    name={member.teamName}
                                    size="sm"
                                  />
                                  <span className="truncate">
                                    {member.teamName} ({member.teamCode})
                                  </span>
                                </p>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                              <span className="font-display text-sm font-bold text-foreground tabular-nums">
                                {formatStatNumber(member.fantasyPoints)}{' '}
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  {t.common.dp}
                                </span>
                              </span>
                              {activeLeague.userRole === 'PRESIDENT' &&
                              member.userId !== user?.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    title={isEs ? 'Ceder presidencia' : 'Transfer presidency'}
                                    onClick={() => {
                                      setMemberAction({
                                        type: 'transfer',
                                        userId: member.userId,
                                        username: member.username,
                                      });
                                    }}
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-primary"
                                  >
                                    <Crown className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title={isEs ? 'Expulsar mánager' : 'Kick manager'}
                                    onClick={() => {
                                      setMemberAction({
                                        type: 'kick',
                                        userId: member.userId,
                                        username: member.username,
                                      });
                                    }}
                                    className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-card text-muted-foreground hover:border-destructive/60 hover:text-destructive"
                                  >
                                    <UserMinus className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          </div>

                          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                            <div
                              className={`h-full rounded-full transition-all ${
                                isSelf ? 'bg-primary' : 'bg-primary/65'
                              }`}
                              style={{ width: `${String(barPct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(activeLeagueDetailQuery.data?.members ?? []).map((member) => (
                  <div
                    key={member.userId}
                    className="flex min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-surface-deep/75 px-2.5 py-2 text-sm sm:px-3 sm:py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2 sm:gap-2.5">
                      <UserAvatar
                        initials={member.initials}
                        username={member.username}
                        avatarUrl={member.avatarUrl ?? null}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                          <span className="truncate font-semibold text-foreground">
                            {member.username}
                          </span>
                          <span className="text-[11px] text-muted-foreground">{member.tag}</span>
                          <Badge variant={member.role === 'PRESIDENT' ? 'primary' : 'outline'}>
                            {member.role === 'PRESIDENT' ? <Crown className="h-3 w-3" /> : null}
                            {translateLeagueRole(member.role, language)}
                          </Badge>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <TeamLogo code={member.teamCode} name={member.teamName} size="sm" />
                          <span className="truncate sm:hidden">{member.teamCode}</span>
                          <span className="hidden truncate sm:inline">
                            {member.teamName} ({member.teamCode})
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1 text-right tabular-nums">
                      <div>
                        <p className="font-display font-bold text-primary">#{member.rank}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatStatNumber(member.fantasyPoints)} {t.common.dp}
                        </p>
                      </div>
                      {activeLeague.userRole === 'PRESIDENT' && member.userId !== user?.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            title={isEs ? 'Ceder presidencia' : 'Transfer presidency'}
                            onClick={() => {
                              setMemberAction({
                                type: 'transfer',
                                userId: member.userId,
                                username: member.username,
                              });
                            }}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-primary"
                          >
                            <Crown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            title={isEs ? 'Expulsar mánager' : 'Kick manager'}
                            onClick={() => {
                              setMemberAction({
                                type: 'kick',
                                userId: member.userId,
                                username: member.username,
                              });
                            }}
                            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-border bg-card text-muted-foreground hover:border-destructive/60 hover:text-destructive"
                          >
                            <UserMinus className="h-3 w-3" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeLeagueDetailQuery.data ? (
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border/70 bg-surface-deep/50 px-3 py-2 text-[11px]">
                <Badge
                  variant={
                    activeLeagueDetailQuery.data.rules.playoffsEnabled ? 'primary' : 'outline'
                  }
                >
                  {activeLeagueDetailQuery.data.rules.playoffsEnabled
                    ? isEs
                      ? 'Playoffs Top-8: ON'
                      : 'Top-8 Playoffs: ON'
                    : isEs
                      ? 'Playoffs: OFF'
                      : 'Playoffs: OFF'}
                </Badge>
                <Badge
                  variant={activeLeagueDetailQuery.data.rules.waiversEnabled ? 'info' : 'outline'}
                >
                  {isEs ? 'Agentes libres' : 'Waivers'}:{' '}
                  {activeLeagueDetailQuery.data.rules.waiversEnabled ? 'ON' : 'OFF'}
                </Badge>
                <Badge
                  variant={
                    activeLeagueDetailQuery.data.rules.autoSubEnabled ? 'success' : 'outline'
                  }
                >
                  {isEs ? 'Auto-sub' : 'Auto-sub'}:{' '}
                  {activeLeagueDetailQuery.data.rules.autoSubEnabled ? 'ON' : 'OFF'}
                </Badge>
                <Badge variant="outline">
                  {isEs ? 'Entrenos' : 'Training'}:{' '}
                  {activeLeagueDetailQuery.data.rules.maxTrainingSlots}
                </Badge>
              </div>
            ) : null}

            {rulesOpen && activeLeagueDetailQuery.data ? (
              <div className="space-y-3 rounded-lg border border-border bg-surface-deep/70 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold tracking-wider text-foreground uppercase">
                      {isEs ? 'Configuración y reglas de la liga' : 'Commissioner League Rules'}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      {activeLeague.userRole === 'PRESIDENT'
                        ? isEs
                          ? 'Como presidente puedes ajustar el reglamento de la liga.'
                          : 'As president you can adjust your league ruleset.'
                        : isEs
                          ? 'Solo el presidente puede modificar estas reglas.'
                          : 'Only the league president can edit these settings.'}
                    </p>
                  </div>
                  {activeLeague.userRole === 'PRESIDENT' && Object.keys(rulesDraft).length > 0 ? (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={updateRulesMutation.isPending}
                      onClick={() => {
                        updateRulesMutation.mutate(rulesDraft);
                      }}
                    >
                      {isEs ? 'Guardar reglas' : 'Save rules'}
                    </Button>
                  ) : null}
                </div>

                {(() => {
                  const currentRules: LeagueRulesConfig = {
                    ...activeLeagueDetailQuery.data.rules,
                    ...rulesDraft,
                  };
                  const canEdit = activeLeague.userRole === 'PRESIDENT';
                  return (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <label className="flex items-center justify-between gap-2 rounded border border-border bg-card px-3 py-2">
                        <span>{isEs ? 'Playoffs Top 8' : 'Top-8 Playoffs'}</span>
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={currentRules.playoffsEnabled}
                          onChange={(e) => {
                            setRulesDraft((prev) => ({
                              ...prev,
                              playoffsEnabled: e.target.checked,
                            }));
                          }}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded border border-border bg-card px-3 py-2">
                        <span>{isEs ? 'Agentes libres' : 'Free Agents'}</span>
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={currentRules.waiversEnabled}
                          onChange={(e) => {
                            setRulesDraft((prev) => ({
                              ...prev,
                              waiversEnabled: e.target.checked,
                            }));
                          }}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded border border-border bg-card px-3 py-2">
                        <span>{isEs ? 'Auto-sustitutos' : 'Auto-Substitutes'}</span>
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={currentRules.autoSubEnabled}
                          onChange={(e) => {
                            setRulesDraft((prev) => ({
                              ...prev,
                              autoSubEnabled: e.target.checked,
                            }));
                          }}
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 rounded border border-border bg-card px-3 py-2">
                        <span>{isEs ? 'Planes tácticos' : 'Tactical Plans'}</span>
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={currentRules.tacticsEnabled}
                          onChange={(e) => {
                            setRulesDraft((prev) => ({
                              ...prev,
                              tacticsEnabled: e.target.checked,
                            }));
                          }}
                        />
                      </label>

                      <label className="flex flex-col gap-1 rounded border border-border bg-card px-3 py-2">
                        <span className="text-muted-foreground">
                          {isEs ? 'Premio $/DP victoria' : 'Win reward $/DP'}
                        </span>
                        <input
                          type="number"
                          step={5000}
                          min={25000}
                          max={300000}
                          disabled={!canEdit}
                          value={currentRules.winRewardPerDp}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setRulesDraft((prev) => ({ ...prev, winRewardPerDp: val }));
                            }
                          }}
                          className="rounded border border-border bg-surface-deep px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 rounded border border-border bg-card px-3 py-2">
                        <span className="text-muted-foreground">
                          {isEs ? 'Valor mín. traspaso (%)' : 'Min trade value (%)'}
                        </span>
                        <input
                          type="number"
                          min={30}
                          max={90}
                          disabled={!canEdit}
                          value={currentRules.minTradeValuePercent}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setRulesDraft((prev) => ({ ...prev, minTradeValuePercent: val }));
                            }
                          }}
                          className="rounded border border-border bg-surface-deep px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 rounded border border-border bg-card px-3 py-2">
                        <span className="text-muted-foreground">
                          {isEs ? 'Máx. contraofertas' : 'Max counter depth'}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={8}
                          disabled={!canEdit}
                          value={currentRules.maxCounterofferDepth}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setRulesDraft((prev) => ({
                                ...prev,
                                maxCounterofferDepth: val,
                              }));
                            }
                          }}
                          className="rounded border border-border bg-surface-deep px-2 py-1 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 rounded border border-border bg-card px-3 py-2">
                        <span className="text-muted-foreground">
                          {isEs ? 'Plazas entrenamiento' : 'Training slots'}
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={6}
                          disabled={!canEdit}
                          value={currentRules.maxTrainingSlots}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isFinite(val)) {
                              setRulesDraft((prev) => ({ ...prev, maxTrainingSlots: val }));
                            }
                          }}
                          className="rounded border border-border bg-surface-deep px-2 py-1 text-xs"
                        />
                      </label>
                    </div>
                  );
                })()}
              </div>
            ) : null}

            {activeLeague.userRole === 'PRESIDENT' &&
            (leagueInvitationsQuery.data ?? []).length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {t.leagues.issuedInvitations}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(leagueInvitationsQuery.data ?? []).map((inv) => (
                    <Badge
                      key={inv.id}
                      variant={
                        inv.status === 'ACCEPTED'
                          ? 'success'
                          : inv.status === 'PENDING'
                            ? 'warning'
                            : 'outline'
                      }
                    >
                      {inv.invitedTag} · {translateInvitationStatus(inv.status, language)}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <ModalDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
        }}
        title={t.leagues.createModalTitle}
        description={t.leagues.createModalDesc}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-league-name" className="text-xs font-semibold uppercase">
              {t.leagues.leagueNameLabel}
            </label>
            <Input
              id="new-league-name"
              placeholder={t.leagues.leagueNamePlaceholder}
              value={leagueName}
              onChange={(e) => {
                setLeagueName(e.target.value);
              }}
              minLength={3}
              maxLength={64}
              required
            />
          </div>

          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setCreateOpen(false);
              }}
            >
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={createLeagueMutation.isPending}
            >
              {createLeagueMutation.isPending ? t.leagues.creatingBtn : t.leagues.createConfirmBtn}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={inviteOpen}
        onClose={() => {
          setInviteOpen(false);
        }}
        title={t.leagues.inviteModalTitle}
        description={t.leagues.inviteModalDesc}
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="invite-tag" className="text-xs font-semibold uppercase">
              {t.leagues.exactTagLabel}
            </label>
            <Input
              id="invite-tag"
              inputMode="numeric"
              maxLength={7}
              placeholder="#731000"
              value={inviteTag}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                setInviteTag(digits.length > 0 ? `#${digits}` : '');
              }}
              className="font-mono tracking-wider"
              required
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setInviteOpen(false);
              }}
            >
              {t.common.close}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={sendInviteMutation.isPending || inviteTag.replace(/\D/g, '').length !== 6}
            >
              {sendInviteMutation.isPending ? t.leagues.sendingBtn : t.leagues.sendInviteBtn}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={leaveOpen}
        onClose={() => {
          setLeaveOpen(false);
        }}
        title={isEs ? `Salir de ${activeLeague?.name ?? ''}` : `Leave ${activeLeague?.name ?? ''}`}
        description={
          activeLeague?.userRole === 'PRESIDENT'
            ? isEs
              ? 'Como presidente, debes elegir un sucesor si quedan otros mánagers humanos. Si eres el último miembro, la liga se eliminará.'
              : 'As president, pick a successor if other human managers remain. If you are the last member, the league will be removed.'
            : isEs
              ? 'Tu franquicia pasará a ser controlada por la CPU. Tu cuenta no se verá afectada.'
              : 'Your franchise will be handed over to CPU control. Your account stays intact.'
        }
      >
        <div className="space-y-4">
          {activeLeague?.userRole === 'PRESIDENT'
            ? (() => {
                const otherMembers = (activeLeagueDetailQuery.data?.members ?? []).filter(
                  (m) => m.userId !== user?.id,
                );
                if (otherMembers.length === 0) {
                  return (
                    <p className="rounded border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                      {isEs
                        ? 'Eres el único participante humano. Al salir, la liga se eliminará de forma permanente.'
                        : 'You are the only human participant. Leaving will permanently delete this league.'}
                    </p>
                  );
                }
                return (
                  <div className="space-y-1.5">
                    <label htmlFor="successor-select" className="text-xs font-semibold uppercase">
                      {isEs ? 'Nuevo presidente' : 'Successor president'}
                    </label>
                    <select
                      id="successor-select"
                      value={successorUserId}
                      onChange={(e) => {
                        setSuccessorUserId(e.target.value);
                      }}
                      className="h-9 w-full rounded-md border border-border bg-surface-deep px-3 text-sm text-foreground"
                    >
                      {otherMembers.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {m.username} ({m.teamCode})
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })()
            : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setLeaveOpen(false);
              }}
            >
              {t.common.cancel}
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={leaveLeagueMutation.isPending}
              onClick={() => {
                leaveLeagueMutation.mutate();
              }}
            >
              {isEs ? 'Confirmar salida' : 'Confirm leave'}
            </Button>
          </div>
        </div>
      </ModalDialog>

      <ModalDialog
        open={memberAction !== null}
        onClose={() => {
          setMemberAction(null);
        }}
        title={
          memberAction?.type === 'kick'
            ? isEs
              ? `Expulsar a ${memberAction.username}`
              : `Kick ${memberAction.username}`
            : isEs
              ? `Ceder presidencia a ${memberAction?.username ?? ''}`
              : `Transfer presidency to ${memberAction?.username ?? ''}`
        }
        description={
          memberAction?.type === 'kick'
            ? isEs
              ? 'El usuario dejará la liga y su equipo pasará a ser dirigido por la CPU.'
              : 'This manager will be removed from the league and their team will switch to CPU control.'
            : isEs
              ? 'Pasarás a ser miembro normal y el usuario elegido tendrá permisos de presidente.'
              : 'You will become a regular member and this manager will assume presidency.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setMemberAction(null);
            }}
          >
            {t.common.cancel}
          </Button>
          <Button
            variant={memberAction?.type === 'kick' ? 'danger' : 'primary'}
            size="sm"
            disabled={kickMemberMutation.isPending || transferPresidencyMutation.isPending}
            onClick={() => {
              if (!memberAction) return;
              if (memberAction.type === 'kick') {
                kickMemberMutation.mutate(memberAction.userId);
              } else {
                transferPresidencyMutation.mutate(memberAction.userId);
              }
            }}
          >
            {isEs ? 'Confirmar' : 'Confirm'}
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
