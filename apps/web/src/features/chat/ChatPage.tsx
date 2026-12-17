import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Search, Send } from 'lucide-react';
import { type SyntheticEvent, useEffect, useMemo, useRef, useState } from 'react';

import { UserAvatar } from '@/components/players/PlayerBadges';
import { NoActiveLeagueCard } from '@/components/shared/EmptyState';
import { ErrorFallbackCard, LoadingSkeletonCard } from '@/components/shared/LoadingErrorStates';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { useToast } from '@/components/ui/toast-context';
import { useDreamFiveState } from '@/hooks/use-dreamfive-state';
import { useI18n } from '@/hooks/use-i18n';
import { getLocaleCode } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { chatApi } from '@/services/dreamfive-api';

export function ChatPage() {
  const { activeLeague, user } = useDreamFiveState();
  const { language } = useI18n();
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

  const messages = useMemo(() => {
    const all = chatQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (m) =>
        m.content.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        (m.teamCode?.toLowerCase().includes(q) ?? false),
    );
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
            ? 'Conversación en tiempo real entre los mánagers de la liga.'
            : 'Live manager-to-manager chat for your league.'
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
              placeholder={isEs ? 'Buscar mensajes...' : 'Search messages...'}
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
