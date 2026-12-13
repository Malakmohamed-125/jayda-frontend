import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NativeSelect } from '@/components/ui/native-select';
import type { Schemas } from '@/lib/api/schema';
import { formatDateTime, formatTime } from '@/lib/dates/format';
import type { VitalMeasure } from '@/lib/clinical/vitals';

const W = 640;
const H = 200;
const PAD = { top: 12, right: 16, bottom: 28, left: 40 };

/**
 * One measure over time: a single 2px line with 8px markers, the provisional normal range as a
 * recessive band, and a table view below for screen readers and exact values.
 */
export function VitalsTrend({
  vitals,
  ranges,
}: {
  vitals: Schemas['VitalSign'][];
  ranges: Schemas['VitalRange'][];
}) {
  const { t, i18n } = useTranslation();
  const [measure, setMeasure] = useState<VitalMeasure>('pulse');
  const [hover, setHover] = useState<number | null>(null);
  const points = vitals
    .filter((v) => v[measure] !== null)
    .map((v) => ({
      at: new Date(v.takenAt).getTime(),
      iso: v.takenAt,
      value: v[measure] as number,
    }))
    .sort((a, b) => a.at - b.at);
  const range = ranges.find((r) => r.measure === measure);
  const values = [...points.map((p) => p.value), range?.low ?? NaN, range?.high ?? NaN].filter(
    (n) => Number.isFinite(n),
  );
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const span = max - min || 1;
  const yMin = min - span * 0.1;
  const yMax = max + span * 0.1;
  const tMin = points[0]?.at ?? 0;
  const tMax = points.at(-1)?.at ?? 1;
  const x = (at: number) =>
    PAD.left + (tMax === tMin ? 0.5 : (at - tMin) / (tMax - tMin)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const path = points
    .map((p, i) => `${i ? 'L' : 'M'}${x(p.at).toFixed(1)},${y(p.value).toFixed(1)}`)
    .join(' ');
  const first = points[0];
  const last = points.at(-1);
  const hovered = hover === null ? null : points[hover];
  return (
    <div className="space-y-2" data-testid="vitals-trend">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium" htmlFor="trend-measure">
          {t('clinical.vitals.trendMeasure')}
        </label>
        <NativeSelect
          id="trend-measure"
          className="w-48"
          value={measure}
          onChange={(e) => {
            setMeasure(e.target.value as VitalMeasure);
            setHover(null);
          }}
        >
          {(['pulse', 'bpSys', 'bpDia', 'tempC', 'rr', 'spo2', 'urineMl'] as const).map((m) => (
            <option key={m} value={m}>
              {t(`clinical.vitals.measures.${m}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      {points.length < 2 || !first || !last ? (
        <p className="text-sm text-slate-500">{t('clinical.vitals.trendTooFew')}</p>
      ) : (
        <div className="relative" dir="ltr">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full"
            role="img"
            aria-label={t('clinical.vitals.trendLabel', {
              measure: t(`clinical.vitals.measures.${measure}`),
            })}
            onMouseLeave={() => setHover(null)}
          >
            {range && range.low !== null && range.high !== null ? (
              <rect
                x={PAD.left}
                width={W - PAD.left - PAD.right}
                y={y(range.high)}
                height={Math.max(0, y(range.low) - y(range.high))}
                className="fill-emerald-50"
              />
            ) : null}
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={H - PAD.bottom}
              y2={H - PAD.bottom}
              className="stroke-slate-300"
            />
            {[yMin + (yMax - yMin) * 0.1, (yMin + yMax) / 2, yMax - (yMax - yMin) * 0.1].map(
              (v) => (
                <text
                  key={v}
                  x={PAD.left - 6}
                  y={y(v) + 4}
                  textAnchor="end"
                  className="fill-slate-500 text-[11px]"
                >
                  {Math.round(v)}
                </text>
              ),
            )}
            <text x={x(tMin)} y={H - 8} textAnchor="start" className="fill-slate-500 text-[11px]">
              {formatTime(first.iso, i18n.language)}
            </text>
            <text x={x(tMax)} y={H - 8} textAnchor="end" className="fill-slate-500 text-[11px]">
              {formatTime(last.iso, i18n.language)}
            </text>
            <path d={path} fill="none" strokeWidth={2} className="stroke-sky-700" />
            {points.map((p, i) => (
              <g key={p.iso}>
                <circle
                  cx={x(p.at)}
                  cy={y(p.value)}
                  r={4}
                  strokeWidth={2}
                  className="fill-sky-700 stroke-white"
                />
                <circle
                  cx={x(p.at)}
                  cy={y(p.value)}
                  r={12}
                  fill="transparent"
                  onMouseEnter={() => setHover(i)}
                />
              </g>
            ))}
          </svg>
          {hovered ? (
            <div
              className="pointer-events-none absolute rounded-md border border-slate-200 bg-white px-2 py-1 text-xs shadow"
              style={{
                left: `${(x(hovered.at) / W) * 100}%`,
                top: `${(y(hovered.value) / H) * 100}%`,
                transform: 'translate(-50%, -130%)',
              }}
            >
              <div className="font-semibold">{hovered.value}</div>
              <div className="text-slate-500">{formatDateTime(hovered.iso, i18n.language)}</div>
            </div>
          ) : null}
        </div>
      )}
      {range ? (
        <p className="text-xs text-slate-500">
          {t('clinical.vitals.rangeBand', {
            low: range.low ?? '—',
            high: range.high ?? '—',
            unit: range.unit,
          })}
        </p>
      ) : null}
    </div>
  );
}
