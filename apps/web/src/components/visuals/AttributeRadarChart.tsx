import { cn } from '@/lib/utils';

export interface RadarAttributes {
  readonly offense: number;
  readonly defense: number;
  readonly playmaking: number;
  readonly rebounding: number;
  readonly athleticism: number;
  readonly iq: number;
}

export interface RadarSeries {
  readonly name: string;
  readonly values: RadarAttributes;
  readonly strokeClass: string;
  readonly fillClass: string;
  readonly dotClass: string;
}

const AXES: readonly {
  readonly key: keyof RadarAttributes;
  readonly labelEs: string;
  readonly labelEn: string;
}[] = [
  { key: 'offense', labelEs: 'ATQ', labelEn: 'OFF' },
  { key: 'playmaking', labelEs: 'PAS', labelEn: 'PLY' },
  { key: 'iq', labelEs: 'IQ', labelEn: 'IQ' },
  { key: 'defense', labelEs: 'DEF', labelEn: 'DEF' },
  { key: 'rebounding', labelEs: 'REB', labelEn: 'REB' },
  { key: 'athleticism', labelEs: 'FIS', labelEn: 'ATH' },
];

const CX = 140;
const CY = 128;
const MAX_R = 86;

function polarPoint(axisIndex: number, ratio: number): { readonly x: number; readonly y: number } {
  const angle = -Math.PI / 2 + (axisIndex * 2 * Math.PI) / AXES.length;
  return {
    x: CX + Math.cos(angle) * MAX_R * ratio,
    y: CY + Math.sin(angle) * MAX_R * ratio,
  };
}

function buildPolygonPoints(values: RadarAttributes): string {
  return AXES.map((axis, idx) => {
    const clamped = Math.max(0, Math.min(99, values[axis.key])) / 99;
    const pt = polarPoint(idx, clamped);
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');
}

export function AttributeRadarChart({
  series,
  language = 'es',
  className,
}: {
  readonly series: readonly RadarSeries[];
  readonly language?: 'en' | 'es';
  readonly className?: string;
}) {
  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <svg
        viewBox="0 0 280 256"
        className="h-auto w-full max-w-[290px]"
        role="img"
        aria-label={language === 'es' ? 'Radar de atributos' : 'Attribute radar chart'}
      >
        {rings.map((r) => (
          <polygon
            key={r}
            points={AXES.map((_, idx) => {
              const p = polarPoint(idx, r);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            }).join(' ')}
            fill="none"
            stroke="currentColor"
            className="text-border/80"
            strokeWidth={r === 1 ? '1.3' : '0.8'}
            strokeDasharray={r === 1 ? undefined : '3 3'}
          />
        ))}

        {AXES.map((axis, idx) => {
          const edge = polarPoint(idx, 1);
          const labelPt = polarPoint(idx, 1.24);
          const primaryVal = series[0]?.values[axis.key];
          const secondVal = series[1]?.values[axis.key];
          return (
            <g key={axis.key}>
              <line
                x1={CX}
                y1={CY}
                x2={edge.x}
                y2={edge.y}
                stroke="currentColor"
                className="text-border/70"
                strokeWidth="0.9"
              />
              <text
                x={labelPt.x}
                y={labelPt.y}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-muted-foreground text-[10px] font-bold tracking-wider uppercase"
              >
                {language === 'es' ? axis.labelEs : axis.labelEn}
              </text>
              {primaryVal !== undefined ? (
                <text
                  x={labelPt.x}
                  y={labelPt.y + 12}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="fill-foreground font-mono text-[10px] font-bold tabular-nums"
                >
                  {secondVal !== undefined
                    ? `${String(primaryVal)} / ${String(secondVal)}`
                    : String(primaryVal)}
                </text>
              ) : null}
            </g>
          );
        })}

        {series.map((item) => (
          <g key={item.name}>
            <polygon
              points={buildPolygonPoints(item.values)}
              className={cn(item.fillClass, item.strokeClass)}
              strokeWidth="2"
              strokeLinejoin="round"
            />
            {AXES.map((axis, idx) => {
              const clamped = Math.max(0, Math.min(99, item.values[axis.key])) / 99;
              const pt = polarPoint(idx, clamped);
              return (
                <circle
                  key={`${item.name}-${axis.key}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="3.2"
                  className={item.dotClass}
                />
              );
            })}
          </g>
        ))}
      </svg>

      {series.length > 1 ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3 text-[11px]">
          {series.map((item) => (
            <span key={item.name} className="inline-flex items-center gap-1.5 text-foreground">
              <span
                className={cn('h-2.5 w-2.5 rounded-full', item.dotClass.replace('fill-', 'bg-'))}
              />
              <span className="font-semibold">{item.name}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
