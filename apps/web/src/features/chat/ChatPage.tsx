import type { TransferStatus } from '@dreamfive/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowLeftRight, ExternalLink, MessageSquare, Search, Send, X } from 'lucide-react';
import { type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';

import { PositionBadge, TeamLogo, UserAvatar } from '@/components/players/PlayerBadges';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useToast } from '@/components/ui/toast-context';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions } from '@/lib/formatters';
import { getLocaleCode } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { chatApi, transfersApi } from '@/services/dreamfive-api';

function getOfferStatusMeta(
  status: TransferStatus,
  isEs: boolean,
): { readonly label: string; readonly variant: BadgeVariant } {
  switch (status) {
    case 'PENDING':
      return { label: isEs ? 'Pendiente' : 'Pending', variant: 'warning' };
    case 'ACCEPTED':
      return { label: isEs ? 'Aceptada' : 'Accepted', variant: 'success' };
    case 'COUNTERED':
      return { label: isEs ? 'Contraoferta' : 'Countered', variant: 'info' };
    case 'CANCELLED':
      return { label: isEs ? 'Cancelada' : 'Cancelled', variant: 'outline' };
    case 'EXPIRED':
      return { label: isEs ? 'Caducada' : 'Expired', variant: 'outline' };
    case 'REJECTED':
      return { label: isEs ? 'Rechazada' : 'Rejected', variant: 'danger' };
  }
}

export function ChatPage() {
  const { activeLeague, user } = useDreamFiveState();
  const { language, t } = useI18n();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const leagueId = activeLeague?.id;
  const isEs = language === 'es';

  const [draft, setDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const chatQuery = useQuery({
    queryKey: ['league', leagueId, 'chat'],
    queryFn: () => chatApi.list(leagueId ?? '', 100),
    enabled: Boolean(leagueId),
    refetchInterval: 15_000,
  });

  const sendMutation = useMutation({
    mutationFn: (content: string) => chatApi.send(leagueId ?? '', content),
    onSuccess: () => {
      setDraft('');
      void queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'chat'] });
    },
    onError: (err: unknown) => {
      showToast({
        tone: 'error',
        title: isEs ? 'No se pudo enviar el mensaje' : 'Could not send message',
        message:
          err instanceof Error ? err.message : isEs ? 'Error inesperado.' : 'Unexpected error.',
      });
    },
  });

  const rejectTradeMutation = useMutation({
    mutationFn: (offerId: string) => transfersApi.reject(leagueId ?? '', offerId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'chat'] }),
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'transfers'] }),
        queryClient.invalidateQueries({ queryKey: ['league', leagueId, 'alerts'] }),
      ]);
      showToast({
        tone: 'success',
        title: t.transfersPage.rejectedToastTitle,
        message: t.transfersPage.rejectedToastMsg,
      });
    },
    onError: (err: unknown) => {
      showToast({
        tone: 'error',
        message: err instanceof Error ? err.message : t.transfersPage.rejectErrFallback,
      });
    },
  });

  const messages = useMemo(() => {
    const all = chatQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter((m) => {
      if (
        m.content.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        (m.teamCode?.toLowerCase().includes(q) ?? false)
      ) {
        return true;
      }
      if (m.tradeOffer) {
        const offer = m.tradeOffer;
        return (
          offer.proposingTeamName.toLowerCase().includes(q) ||
          offer.receivingTeamName.toLowerCase().includes(q) ||
          offer.proposingTeamCode.toLowerCase().includes(q) ||
          offer.receivingTeamCode.toLowerCase().includes(q) ||
          offer.offeredPlayers.some((p) => p.name.toLowerCase().includes(q)) ||
          offer.requestedPlayers.some((p) => p.name.toLowerCase().includes(q))
        );
      }
      return false;
    });
  }, [chatQuery.data, searchQuery]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!activeLeague || !leagueId) {
    return <NoActiveLeagueCard />;
  }

  const handleSubmit = (ev: SyntheticEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const text = draft.trim();
    if (!text || sendMutation.isPending) return;
    sendMutation.mutate(text);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEs ? `Chat · ${activeLeague.name}` : `League Chat · ${activeLeague.name}`}
        description={
          isEs
            ? 'Conversación en tiempo real y ofertas de traspaso entre mánagers de la liga.'
            : 'Live manager chat and player-to-player trade proposals.'
        }
        actions={
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
              }}
              placeholder={isEs ? 'Buscar mensajes o traspasos...' : 'Search messages or trades...'}
              className="h-9 w-full rounded-md border border-border bg-card pr-3 pl-8 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
        }
      />

      <Card>
        <CardContent className="flex h-[calc(100dvh-15rem)] max-h-[720px] min-h-[340px] flex-col p-3 sm:p-4">
          {chatQuery.isLoading ? (
            <LoadingSkeletonCard />
          ) : chatQuery.error ? (
            <ErrorFallbackCard
              title={isEs ? 'Error al cargar el chat' : 'Could not load chat'}
              onRetry={() => {
                void chatQuery.refetch();
              }}
            />
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-muted-foreground">
                  <MessageSquare className="mb-2 h-8 w-8 opacity-40" />
                  <p className="text-sm font-medium text-foreground">
                    {isEs ? 'Sin mensajes todavía' : 'No messages yet'}
                  </p>
                  <p className="mt-1 text-xs">
                    {isEs
                      ? 'Rompe el hielo y comenta la jornada o negocia traspasos.'
                      : 'Start the conversation about matchups or trade talks.'}
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.userId === user?.id;
                  const timeStr = new Date(msg.createdAt).toLocaleTimeString(
                    getLocaleCode(language),
                    { hour: '2-digit', minute: '2-digit' },
                  );

                  if (msg.tradeOffer) {
                    const offer = msg.tradeOffer;
                    const statusMeta = getOfferStatusMeta(offer.status, isEs);
                    const canReject =
                      offer.status === 'PENDING' &&
                      offer.receivingTeamId === activeLeague.userTeamId;

                    return (
                      <div key={msg.id} className="flex justify-center">
                        <div
                          data-testid={`chat-trade-offer-${offer.offerId}`}
                          className="w-full max-w-xl rounded-xl border border-primary/40 bg-surface-deep/90 p-3.5 text-xs shadow-sm"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-primary/35 bg-primary/15 text-primary">
                                <ArrowLeftRight className="h-3.5 w-3.5" />
                              </span>
                              <div>
                                <p className="font-semibold text-foreground">
                                  {offer.counterChainDepth > 0
                                    ? isEs
                                      ? `Contraoferta #${String(offer.counterChainDepth)}`
                                      : `Counteroffer #${String(offer.counterChainDepth)}`
                                    : isEs
                                      ? 'Oferta de traspaso'
                                      : 'Trade Offer'}
                                </p>
                                <p className="text-[10px] text-muted-foreground">
                                  {msg.username} · {timeStr}
                                </p>
                              </div>
                            </div>
                            <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                          </div>

                          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                            <div className="space-y-1.5 rounded-lg border border-border/70 bg-card/70 p-2.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                                <TeamLogo
                                  code={offer.proposingTeamCode}
                                  name={offer.proposingTeamName}
                                  size="sm"
                                />
                                <span className="truncate">{offer.proposingTeamName}</span>
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  ({isEs ? 'ofrece' : 'offers'})
                                </span>
                              </div>
                              <div className="space-y-1">
                                {offer.offeredPlayers.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between gap-1.5 text-[11px]"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <PositionBadge position={p.position} />
                                      <span className="truncate font-medium text-foreground">
                                        {p.name}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                                      {formatMillions(p.priceMillions)}
                                    </span>
                                  </div>
                                ))}
                                {offer.cashOfferedMillions > 0 ? (
                                  <p className="pt-0.5 text-[11px] font-semibold text-[var(--tone-success)] tabular-nums">
                                    + {formatMillions(offer.cashOfferedMillions)}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            <div className="space-y-1.5 rounded-lg border border-border/70 bg-card/70 p-2.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                                <TeamLogo
                                  code={offer.receivingTeamCode}
                                  name={offer.receivingTeamName}
                                  size="sm"
                                />
                                <span className="truncate">{offer.receivingTeamName}</span>
                                <span className="text-[10px] font-normal text-muted-foreground">
                                  ({isEs ? 'entrega' : 'sends'})
                                </span>
                              </div>
                              <div className="space-y-1">
                                {offer.requestedPlayers.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex items-center justify-between gap-1.5 text-[11px]"
                                  >
                                    <span className="flex min-w-0 items-center gap-1.5">
                                      <PositionBadge position={p.position} />
                                      <span className="truncate font-medium text-foreground">
                                        {p.name}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                                      {formatMillions(p.priceMillions)}
                                    </span>
                                  </div>
                                ))}
                                {offer.cashRequestedMillions > 0 ? (
                                  <p className="pt-0.5 text-[11px] font-semibold text-[var(--tone-warning)] tabular-nums">
                                    + {formatMillions(offer.cashRequestedMillions)}
                                  </p>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border/60 pt-2.5">
                            {canReject ? (
                              <Button
                                size="sm"
                                variant="danger"
                                disabled={rejectTradeMutation.isPending}
                                onClick={() => {
                                  rejectTradeMutation.mutate(offer.offerId);
                                }}
                              >
                                <X className="h-3.5 w-3.5" />
                                {isEs ? 'Rechazar' : 'Reject'}
                              </Button>
                            ) : null}
                            <Link to="/transfers" search={{ offerId: offer.offerId }}>
                              <Button size="sm" variant="primary">
                                <ExternalLink className="h-3.5 w-3.5" />
                                {isEs ? 'Ver traspaso' : 'View trade'}
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={cn('flex items-start gap-2.5', isMine && 'flex-row-reverse')}
                    >
                      <UserAvatar
                        initials={msg.username.slice(0, 2).toUpperCase()}
                        username={msg.username}
                        avatarUrl={msg.userAvatarUrl}
                        size="sm"
                      />
                      <div
                        className={cn(
                          'max-w-[78%] rounded-xl border px-3.5 py-2 text-xs',
                          isMine
                            ? 'border-primary/35 bg-primary/15 text-foreground'
                            : 'border-border bg-secondary/35 text-foreground',
                        )}
                      >
                        <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-semibold text-foreground">{msg.username}</span>
                          {msg.teamCode ? <Badge variant="outline">{msg.teamCode}</Badge> : null}
                          <span className="text-muted-foreground">{timeStr}</span>
                        </div>
                        <p className="leading-relaxed break-words whitespace-pre-wrap">
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center"
          >
            <div className="relative flex-1">
              <input
                type="text"
                maxLength={500}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                }}
                placeholder={
                  isEs ? 'Escribe un mensaje para la liga...' : 'Write a message to the league...'
                }
                className="min-h-[42px] w-full rounded-md border border-border bg-secondary/40 py-2 pr-14 pl-3 text-sm text-foreground focus:border-primary focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 font-mono text-[10px] text-muted-foreground tabular-nums">
                {draft.length}/500
              </span>
            </div>
            <Button
              type="submit"
              disabled={!draft.trim() || sendMutation.isPending}
              className="min-h-[42px] shrink-0"
            >
              <Send className="h-4 w-4" />
              {isEs ? 'Enviar' : 'Send'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
