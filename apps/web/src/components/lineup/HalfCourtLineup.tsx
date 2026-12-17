import { AlertTriangle, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import { useState } from 'react';

import {
  AvailabilityBadge,
  PlayerAvatar,
  PositionBadge,
  RoleBadge,
} from '@/components/players/PlayerBadges';
import { uiToContextTarget, usePlayerContextMenu } from '@/components/players/player-context';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useI18n } from '@/hooks/use-i18n';
import { formatMillions, formatStatNumber } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { Player, Position } from '@/types/fantasy';

const COURT_COORDS: Record<Position, { readonly xPercent: number; readonly yPercent: number }> = {
  C: { xPercent: 57, yPercent: 24 },
  PF: { xPercent: 34, yPercent: 35 },
  SF: { xPercent: 18, yPercent: 54 },
  SG: { xPercent: 82, yPercent: 54 },
  PG: { xPercent: 50, yPercent: 78 },
};

const POSITIONS: readonly Position[] = ['PG', 'SG', 'SF', 'PF', 'C'];

export interface HalfCourtLineupProps {
  readonly roster: readonly Player[];
  readonly starters: Record<Position, string>;
  readonly backups: Record<Position, string | null>;
  readonly isLocked: boolean;
  readonly tacticalPlanLabel: string;
  readonly onSelectStarter: (pos: Position, playerId: string) => void;
  readonly onSelectBackup: (pos: Position, playerId: string | null) => void;
}

function getShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  const firstInitial = parts[0]?.[0] ?? '';
  const lastName = parts.slice(1).join(' ');
  return `${firstInitial}. ${lastName}`;
}

export function HalfCourtLineup({
  roster,
  starters,
  backups,
  isLocked,
  tacticalPlanLabel,
  onSelectStarter,
  onSelectBackup,
}: HalfCourtLineupProps) {
  const { t, f, language } = useI18n();
  const isEs = language === 'es';
  const { getTriggerProps } = usePlayerContextMenu();
  const [activePos, setActivePos] = useState<Position>('PG');

  const byId = new Map(roster.map((p) => [p.id, p]));
  const selectedStarter = byId.get(starters[activePos]);
  const selectedBackupId = backups[activePos];
  const selectedBackup = selectedBackupId ? byId.get(selectedBackupId) : undefined;
  const positionCandidates = roster
    .filter((p) => p.position === activePos)
    .sort((a, b) => b.stats.fpPerGame - a.stats.fpPerGame);

  return (
    <div
      data-testid="lineup-half-court"
      className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(310px,0.9fr)] xl:grid-cols-[minmax(0,1.45fr)_minmax(350px,0.9fr)]"
    >
      <Card className="overflow-hidden border-primary/30 bg-gradient-to-b from-card to-surface-deep">
        <CardHeader className="border-b border-border/60 bg-surface-elevated/70 py-3">
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-sm sm:text-base">
              <UserCheck className="h-4 w-4 text-primary" />
              {isEs ? 'Pizarra táctica · Media cancha' : 'Tactical Half-Court Board'}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="info">{tacticalPlanLabel}</Badge>
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                {isEs ? 'Pulsa una posición para editar' : 'Tap any position to edit'}
              </span>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-2.5 sm:p-4">
          <div className="relative mx-auto aspect-[4/3.35] w-full max-w-[680px] overflow-hidden rounded-xl border border-primary/25 bg-[radial-gradient(ellipse_at_top,color-mix(in_srgb,var(--primary)_14%,var(--card)),var(--surface-deep))] shadow-inner select-none sm:aspect-[4/3.1]">
            <svg
              viewBox="0 0 600 460"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full"
              preserveAspectRatio="none"
            >
              {/* Subtle court parquet horizontal planks */}
              <g stroke="currentColor" className="text-foreground/[0.04]" strokeWidth="1">
                <line x1="24" y1="68" x2="576" y2="68" />
                <line x1="24" y1="116" x2="576" y2="116" />
                <line x1="24" y1="164" x2="576" y2="164" />
                <line x1="24" y1="212" x2="576" y2="212" />
                <line x1="24" y1="260" x2="576" y2="260" />
                <line x1="24" y1="308" x2="576" y2="308" />
                <line x1="24" y1="356" x2="576" y2="356" />
                <line x1="24" y1="404" x2="576" y2="404" />
              </g>

              {/* Outer half-court boundary */}
              <rect
                x="24"
                y="20"
                width="552"
                height="420"
                rx="6"
                fill="none"
                stroke="currentColor"
                className="text-foreground/30"
                strokeWidth="2.5"
              />

              {/* Painted key / lane */}
              <rect
                x="212"
                y="20"
                width="176"
                height="185"
                fill="currentColor"
                className="text-primary/[0.09]"
                stroke="currentColor"
                strokeWidth="2"
              />
              <rect
                x="212"
                y="20"
                width="176"
                height="185"
                fill="none"
                stroke="currentColor"
                className="text-primary/45"
                strokeWidth="2"
              />

              {/* Lane hash marks */}
              <g stroke="currentColor" className="text-primary/45" strokeWidth="2">
                <line x1="204" y1="82" x2="212" y2="82" />
                <line x1="204" y1="114" x2="212" y2="114" />
                <line x1="204" y1="146" x2="212" y2="146" />
                <line x1="204" y1="178" x2="212" y2="178" />
                <line x1="388" y1="82" x2="396" y2="82" />
                <line x1="388" y1="114" x2="396" y2="114" />
                <line x1="388" y1="146" x2="396" y2="146" />
                <line x1="388" y1="178" x2="396" y2="178" />
              </g>

              {/* Free throw circle (solid bottom, dashed top inside paint) */}
              <path
                d="M 240 205 A 60 60 0 0 0 360 205"
                fill="none"
                stroke="currentColor"
                className="text-foreground/35"
                strokeWidth="2"
              />
              <path
                d="M 240 205 A 60 60 0 0 1 360 205"
                fill="none"
                stroke="currentColor"
                className="text-foreground/25"
                strokeWidth="2"
                strokeDasharray="6 6"
              />

              {/* 3-Point Line (corner straight lines + arc) */}
              <path
                d="M 64 20 L 64 134 A 242 225 0 0 0 536 134 L 536 20"
                fill="none"
                stroke="currentColor"
                className="text-foreground/40"
                strokeWidth="2.5"
              />

              {/* Backboard, rim & restricted area arc */}
              <line
                x1="264"
                y1="40"
                x2="336"
                y2="40"
                stroke="currentColor"
                className="text-foreground/60"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <circle
                cx="300"
                cy="54"
                r="10"
                fill="none"
                stroke="currentColor"
                className="text-primary"
                strokeWidth="3"
              />
              <path
                d="M 262 54 A 38 38 0 0 0 338 54"
                fill="none"
                stroke="currentColor"
                className="text-foreground/30"
                strokeWidth="2"
              />

              {/* Half-court bottom center arc */}
              <path
                d="M 238 440 A 62 62 0 0 1 362 440"
                fill="none"
                stroke="currentColor"
                className="text-foreground/30"
                strokeWidth="2"
              />
              <path
                d="M 278 440 A 22 22 0 0 1 322 440"
                fill="none"
                stroke="currentColor"
                className="text-primary/45"
                strokeWidth="2"
              />
            </svg>

            {/* 5 Interactive Circular Position Nodes */}
            {POSITIONS.map((pos) => {
              const coords = COURT_COORDS[pos];
              const player = byId.get(starters[pos]);
              const hasBackup = Boolean(backups[pos]);
              const isSelected = activePos === pos;
              const isUnavailable = player?.status === 'Injured' || player?.status === 'Suspended';
              const isQuestionable = player?.status === 'Questionable';

              return (
                <button
                  key={pos}
                  type="button"
                  data-testid={`court-node-${pos}`}
                  aria-pressed={isSelected}
                  aria-label={`${pos} - ${player?.name ?? t.positions[pos]}`}
                  {...(player ? getTriggerProps(uiToContextTarget(player)) : {})}
                  onClick={() => {
                    setActivePos(pos);
                  }}
                  style={{
                    left: `${String(coords.xPercent)}%`,
                    top: `${String(coords.yPercent)}%`,
                  }}
                  className="group absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer focus:outline-none"
                >
                  <div className="flex flex-col items-center">
                    <div
                      className={cn(
                        'relative flex h-13 w-13 items-center justify-center rounded-full border-2 bg-card/95 shadow-lg backdrop-blur-sm transition-all duration-150 sm:h-16 sm:w-16 md:h-[68px] md:w-[68px]',
                        isSelected
                          ? 'scale-110 border-primary ring-4 ring-primary/30'
                          : isUnavailable
                            ? 'border-red-500 ring-2 ring-red-500/35 group-hover:scale-105'
                            : isQuestionable
                              ? 'border-amber-500 ring-2 ring-amber-500/35 group-hover:scale-105'
                              : 'border-foreground/35 group-hover:scale-105 group-hover:border-primary',
                      )}
                    >
                      {player ? (
                        <PlayerAvatar
                          initials={player.initials}
                          name={player.name}
                          seed={player.id}
                          teamCode={player.teamAbbr}
                          highlight={isSelected}
                          size="md"
                        />
                      ) : (
                        <span className="font-display text-sm font-bold text-muted-foreground">
                          {pos}
                        </span>
                      )}

                      {/* Position tag badge */}
                      <span
                        className={cn(
                          'absolute -top-1.5 -left-1.5 rounded-full border px-1.5 py-0.5 font-display text-[9px] leading-none font-bold tracking-wider uppercase shadow-sm sm:text-[10px]',
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-surface-elevated text-foreground',
                        )}
                      >
                        {pos}
                      </span>

                      {/* Availability / Auto-sub indicators */}
                      {isUnavailable ? (
                        <span
                          title={t.availability[player.status]}
                          className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-red-400 bg-red-600 text-white shadow"
                        >
                          {player.status === 'Suspended' ? (
                            <ShieldAlert className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                        </span>
                      ) : hasBackup ? (
                        <span
                          title={isEs ? 'Auto-sustituto configurado' : 'Auto-sub backup ready'}
                          className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-emerald-400/60 bg-emerald-600 text-white shadow"
                        >
                          <RefreshCw className="h-2.5 w-2.5" />
                        </span>
                      ) : null}
                    </div>

                    {/* Floating player label pill */}
                    <div
                      className={cn(
                        'mt-1.5 max-w-[104px] rounded-md border px-1.5 py-0.5 text-center shadow-md backdrop-blur-md transition-colors sm:max-w-[132px] sm:px-2',
                        isSelected
                          ? 'border-primary/60 bg-card text-foreground'
                          : 'border-border/80 bg-card/90 text-foreground',
                      )}
                    >
                      <p className="truncate text-[10px] leading-tight font-semibold sm:text-[11px]">
                        {player ? getShortName(player.name) : pos}
                      </p>
                      <p className="font-mono text-[9px] font-bold text-primary tabular-nums sm:text-[10px]">
                        {player ? `${formatStatNumber(player.stats.fpPerGame)} DP` : '–'}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quick position pills strip for fast keyboard/mobile switching */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            {POSITIONS.map((pos) => {
              const active = activePos === pos;
              const p = byId.get(starters[pos]);
              const warn = p?.status === 'Injured' || p?.status === 'Suspended';
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => {
                    setActivePos(pos);
                  }}
                  className={cn(
                    'inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                    active
                      ? 'border-primary bg-primary/15 text-primary'
                      : warn
                        ? 'border-red-500/45 bg-red-500/10 text-red-400'
                        : 'border-border bg-surface-deep/70 text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{pos}</span>
                  <span className="hidden text-[11px] font-normal opacity-80 sm:inline">
                    {p ? getShortName(p.name) : '–'}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Right / Bottom Position Editor Drawer */}
      <Card className="flex flex-col border-border bg-card">
        <CardHeader className="border-b border-border/60 bg-surface-elevated/70 py-3">
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PositionBadge position={activePos} />
              <CardTitle className="text-sm sm:text-base">{t.positions[activePos]}</CardTitle>
            </div>
            <Badge variant="outline">
              {f(t.lineup.optionsWithCount, { count: positionCandidates.length })}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="flex flex-1 flex-col gap-4 pt-4">
          {selectedStarter ? (
            <div
              {...getTriggerProps(uiToContextTarget(selectedStarter))}
              title={t.lineup.contextHint}
              className="cursor-context-menu space-y-3 rounded-lg border border-primary/35 bg-surface-deep/80 p-3"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <PlayerAvatar
                    initials={selectedStarter.initials}
                    name={selectedStarter.name}
                    seed={selectedStarter.id}
                    teamCode={selectedStarter.teamAbbr}
                    highlight
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-foreground">
                      {selectedStarter.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {formatMillions(selectedStarter.priceMillions)} · {selectedStarter.age}{' '}
                      {t.common.yearsOld}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-display text-lg font-bold text-primary tabular-nums">
                    {formatStatNumber(selectedStarter.stats.fpPerGame)}
                  </p>
                  <p className="text-[10px] font-semibold text-muted-foreground uppercase">
                    {t.common.dp}/G
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <RoleBadge role={selectedStarter.role} />
                <AvailabilityBadge status={selectedStarter.status} />
                {selectedBackup ? (
                  <Badge variant="info">
                    <RefreshCw className="h-3 w-3" />
                    {getShortName(selectedBackup.name)}
                  </Badge>
                ) : null}
              </div>

              <div className="grid grid-cols-4 gap-1.5 rounded-md border border-border/60 bg-surface-elevated px-2 py-1.5 text-center">
                <div>
                  <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                    {t.playerUi.ptsCol}
                  </p>
                  <p className="text-xs font-bold tabular-nums">
                    {formatStatNumber(selectedStarter.stats.pts)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                    {t.playerUi.rebCol}
                  </p>
                  <p className="text-xs font-bold tabular-nums">
                    {formatStatNumber(selectedStarter.stats.reb)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-muted-foreground uppercase">
                    {t.playerUi.astCol}
                  </p>
                  <p className="text-xs font-bold tabular-nums">
                    {formatStatNumber(selectedStarter.stats.ast)}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold text-primary uppercase">{t.common.dp}</p>
                  <p className="font-display text-xs font-bold text-primary tabular-nums">
                    {formatStatNumber(selectedStarter.stats.fpPerGame)}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              {isEs ? 'Elegir titular en pista' : 'Choose starter on court'}
            </p>
            <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
              {positionCandidates.map((candidate) => {
                const isChosen = candidate.id === starters[activePos];
                const isOut = candidate.status === 'Injured' || candidate.status === 'Suspended';
                return (
                  <button
                    key={candidate.id}
                    type="button"
                    disabled={isLocked}
                    aria-pressed={isChosen}
                    {...getTriggerProps(uiToContextTarget(candidate))}
                    onClick={() => {
                      onSelectStarter(activePos, candidate.id);
                    }}
                    className={cn(
                      'flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                      isChosen
                        ? 'border-primary bg-primary/15 text-foreground'
                        : 'border-border/70 bg-surface-deep/75 text-muted-foreground hover:border-primary/45 hover:text-foreground',
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={cn(
                          'h-2 w-2 shrink-0 rounded-full',
                          isOut
                            ? 'bg-red-500'
                            : candidate.status === 'Questionable'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500',
                        )}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-foreground">{candidate.name}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {t.roleShort[candidate.role]} · {formatMillions(candidate.priceMillions)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 font-display text-sm font-bold text-primary tabular-nums">
                      {formatStatNumber(candidate.stats.fpPerGame)} DP
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-auto border-t border-border/60 pt-3">
            <label
              htmlFor="court-backup-select"
              className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase"
            >
              <RefreshCw className="h-3.5 w-3.5 text-primary" />
              {isEs
                ? `Auto-sustituto para ${activePos} (si causa baja)`
                : `Auto-sub backup for ${activePos}`}
            </label>
            <select
              id="court-backup-select"
              disabled={isLocked}
              value={backups[activePos] ?? ''}
              onChange={(e) => {
                onSelectBackup(activePos, e.target.value || null);
              }}
              className="min-h-[40px] w-full rounded-md border border-border bg-surface-deep px-3 py-2 text-xs text-foreground disabled:opacity-60"
            >
              <option value="">{isEs ? 'Sin suplente automático' : 'No auto-sub'}</option>
              {positionCandidates
                .filter((c) => c.id !== starters[activePos])
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({formatStatNumber(c.stats.fpPerGame)} DP · {t.availability[c.status]})
                  </option>
                ))}
            </select>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
