import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowLeftRight, Bell, CalendarClock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/Badge';
import { useI18n } from '@/hooks/use-i18n';
import { cn } from '@/lib/utils';
import { leaguesApi } from '@/services/dreamfive-api';

export function AlertsBell({ leagueId }: { readonly leagueId: string }) {
  const { language } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const alertsQuery = useQuery({
    queryKey: ['league', leagueId, 'alerts'],
    queryFn: () => leaguesApi.alerts(leagueId),
    staleTime: 20_000,
    refetchInterval: 45_000,
  });

  useEffect(() => {
    if (!open) return;
    const onOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
    };
  }, [open]);

  const items = alertsQuery.data?.items ?? [];
  const total = alertsQuery.data?.counts.total ?? 0;

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
        }}
        aria-label={language === 'es' ? 'Centro de alertas' : 'Alert center'}
        className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground"
      >
        <Bell className="h-4 w-4" />
        {total > 0 ? (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground tabular-nums">
            {total > 9 ? '9+' : total}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-3 shadow-2xl">
          <div className="mb-2 flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-semibold tracking-wider text-foreground uppercase">
              {language === 'es' ? 'Alertas activas' : 'Active Alerts'}
            </span>
            <Badge variant={total > 0 ? 'primary' : 'outline'}>{total}</Badge>
          </div>

          {items.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted-foreground">
              {language === 'es'
                ? 'Todo al día. Tus preferencias de aviso se configuran en Ajustes.'
                : 'All clear. Manage alert toggles anytime in Settings.'}
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-0.5">
              {items.map((alert) => {
                const Icon =
                  alert.type === 'TRADE'
                    ? ArrowLeftRight
                    : alert.type === 'INJURY'
                      ? AlertTriangle
                      : CalendarClock;
                const targetPath: '/transfers' | '/lineup' | '/analytics' | '/mail' =
                  alert.actionPath === '/transfers' ||
                  alert.actionPath === '/lineup' ||
                  alert.actionPath === '/analytics' ||
                  alert.actionPath === '/mail'
                    ? alert.actionPath
                    : alert.type === 'TRADE'
                      ? '/transfers'
                      : '/lineup';
                return (
                  <Link
                    key={alert.id}
                    to={targetPath}
                    onClick={() => {
                      setOpen(false);
                    }}
                    className={cn(
                      'flex items-start gap-2.5 rounded-lg border p-2.5 text-left transition-colors hover:bg-secondary/60',
                      alert.severity === 'danger'
                        ? 'border-destructive/40 bg-destructive/5'
                        : alert.severity === 'warning'
                          ? 'border-amber-500/40 bg-amber-500/5'
                          : 'border-border bg-secondary/20',
                    )}
                  >
                    <Icon
                      className={cn(
                        'mt-0.5 h-4 w-4 shrink-0',
                        alert.severity === 'danger'
                          ? 'text-destructive'
                          : alert.severity === 'warning'
                            ? 'text-amber-500'
                            : 'text-primary',
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {alert.message}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          <div className="mt-2 border-t border-border pt-2 text-right">
            <Link
              to="/settings"
              onClick={() => {
                setOpen(false);
              }}
              className="text-[11px] font-medium text-primary hover:underline"
            >
              {language === 'es' ? 'Configurar alertas →' : 'Configure alerts →'}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
