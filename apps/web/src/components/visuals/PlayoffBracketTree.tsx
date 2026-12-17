import type { PlayoffBracketDto, PlayoffBracketMatchDto } from '@dreamfive/shared';
import { Crown } from 'lucide-react';

import { cn } from '@/lib/utils';

function BracketNode({
  match,
  placeholder,
}: {
  readonly match?: PlayoffBracketMatchDto | null | undefined;
  readonly placeholder: string;
}) {
  if (!match) {
    return (
      <div className="flex h-[72px] items-center justify-center rounded-lg border border-dashed border-border bg-surface-deep/40 px-3 text-center text-[11px] text-muted-foreground">
        {placeholder}
      </div>
    );
  }
  const homeWon = match.winnerTeamId === match.homeTeamId;
  const awayWon = match.winnerTeamId === match.awayTeamId;
  return (
    <div className="flex h-[72px] flex-col justify-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs shadow-sm">
      <div
        className={cn(
          'flex items-center justify-between rounded px-1.5 py-0.5',
          homeWon ? 'bg-primary/15 font-bold text-foreground' : 'text-foreground',
        )}
      >
        <span className="truncate">
          {match.homeSeed ? `#${String(match.homeSeed)} ` : ''}
          {match.homeTeamCode}
        </span>
        <span className="font-mono tabular-nums">{match.homeScore ?? '–'}</span>
      </div>
      <div
        className={cn(
          'flex items-center justify-between rounded px-1.5 py-0.5',
          awayWon ? 'bg-primary/15 font-bold text-foreground' : 'text-foreground',
        )}
      >
        <span className="truncate">
          {match.awaySeed ? `#${String(match.awaySeed)} ` : ''}
          {match.awayTeamCode}
        </span>
        <span className="font-mono tabular-nums">{match.awayScore ?? '–'}</span>
      </div>
    </div>
  );
}

export function PlayoffBracketTree({
  playoffs,
  language,
}: {
  readonly playoffs: PlayoffBracketDto;
  readonly language: 'en' | 'es';
}) {
  const isEs = language === 'es';
  const qf = playoffs.quarterfinals;
  const sf = playoffs.semifinals;

  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[740px] grid-cols-[1fr_44px_1fr_44px_1fr_40px_165px] items-center gap-0">
        {/* Column 1: Quarterfinals (4) */}
        <div className="space-y-4">
          <p className="text-center text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            {isEs ? 'Cuartos' : 'Quarterfinals'}
          </p>
          <BracketNode match={qf[0]} placeholder="QF 1 (#1 vs #8)" />
          <BracketNode match={qf[1]} placeholder="QF 2 (#4 vs #5)" />
          <BracketNode match={qf[2]} placeholder="QF 3 (#2 vs #7)" />
          <BracketNode match={qf[3]} placeholder="QF 4 (#3 vs #6)" />
        </div>

        {/* SVG Connectors QF -> SF */}
        <svg viewBox="0 0 44 360" className="mt-5 h-[336px] w-11" aria-hidden="true">
          <path
            d="M 0 36 H 22 V 124 H 0 M 22 80 H 44"
            fill="none"
            stroke="currentColor"
            className="text-primary/50"
            strokeWidth="2"
          />
          <path
            d="M 0 236 H 22 V 324 H 0 M 22 280 H 44"
            fill="none"
            stroke="currentColor"
            className="text-primary/50"
            strokeWidth="2"
          />
        </svg>

        {/* Column 2: Semifinals (2) */}
        <div className="flex h-[360px] flex-col justify-between pt-5">
          <p className="-mt-5 text-center text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            {isEs ? 'Semifinales' : 'Semifinals'}
          </p>
          <div className="my-auto space-y-[116px]">
            <BracketNode match={sf[0]} placeholder={isEs ? 'Semifinal 1' : 'Semifinal 1'} />
            <BracketNode match={sf[1]} placeholder={isEs ? 'Semifinal 2' : 'Semifinal 2'} />
          </div>
        </div>

        {/* SVG Connectors SF -> Final */}
        <svg viewBox="0 0 44 360" className="mt-5 h-[336px] w-11" aria-hidden="true">
          <path
            d="M 0 80 H 22 V 280 H 0 M 22 180 H 44"
            fill="none"
            stroke="currentColor"
            className="text-primary/65"
            strokeWidth="2"
          />
        </svg>

        {/* Column 3: Final */}
        <div className="flex h-[360px] flex-col justify-between pt-5">
          <p className="-mt-5 text-center text-[10px] font-bold tracking-wider text-muted-foreground uppercase">
            {isEs ? 'Gran Final' : 'Championship'}
          </p>
          <div className="my-auto">
            <BracketNode
              match={playoffs.final}
              placeholder={isEs ? 'Final DreamFive' : 'DreamFive Final'}
            />
          </div>
        </div>

        {/* Connector Final -> Champion */}
        <svg viewBox="0 0 40 360" className="mt-5 h-[336px] w-10" aria-hidden="true">
          <line
            x1="0"
            y1="180"
            x2="40"
            y2="180"
            stroke="currentColor"
            className="text-primary"
            strokeWidth="2.5"
          />
        </svg>

        {/* Column 4: Champion Trophy Card */}
        <div className="flex h-[360px] flex-col justify-center pt-5">
          <div className="flex flex-col items-center rounded-xl border border-primary/50 bg-primary/15 p-3 text-center shadow-sm">
            <Crown className="mb-1.5 h-6 w-6 text-primary" />
            <p className="text-[10px] font-bold tracking-wider text-primary uppercase">
              {isEs ? 'Campeón' : 'Champion'}
            </p>
            <p className="mt-1 text-xs font-bold text-foreground">
              {playoffs.championTeamName
                ? `${playoffs.championTeamCode ?? ''} · ${playoffs.championTeamName}`
                : isEs
                  ? 'Por decidir'
                  : 'TBD'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
