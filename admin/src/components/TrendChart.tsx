import { useMemo, useState, type PointerEvent } from 'react';

import { styled } from 'styled-components';

import { dayLabel, percent } from '../lib/format';
import { usePalette, useWidth } from '../lib/hooks';
import type { BrandStats, SeriesDay } from '../lib/types';
import { Dot, Muted } from './ui';

const MAX_LINES = 5;
const H = 280;
const M = { top: 12, right: 14, bottom: 28, left: 42 };

const Plot = styled.div`
  position: relative;
  svg {
    display: block;
    width: 100%;
    touch-action: pan-y;
  }
  text {
    fill: ${({ theme }) => (theme as any).colors.neutral600};
    font-size: 12px;
  }
`;

const Tip = styled.div`
  position: absolute;
  top: 8px;
  pointer-events: none;
  min-width: 170px;
  padding: 10px 12px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 1.6;
  background: ${({ theme }) => (theme as any).colors.neutral0};
  border: 1px solid ${({ theme }) => (theme as any).colors.neutral200};
  box-shadow: ${({ theme }) => (theme as any).shadows.popupShadow};
  div {
    display: flex;
    align-items: center;
  }
  em {
    font-style: normal;
    margin-left: auto;
    padding-left: 16px;
    font-variant-numeric: tabular-nums;
  }
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
  button {
    display: flex;
    align-items: center;
    padding: 5px 12px;
    border-radius: 16px;
    font-size: 13px;
    cursor: pointer;
    background: none;
    color: ${({ theme }) => (theme as any).colors.neutral600};
    border: 1px solid ${({ theme }) => (theme as any).colors.neutral150};
  }
  button[aria-pressed='true'] {
    color: ${({ theme }) => (theme as any).colors.neutral800};
    border-color: ${({ theme }) => (theme as any).colors.neutral300};
  }
  button:disabled {
    cursor: not-allowed;
    opacity: 0.75;
  }
`;

/** Each point averages up to three run days, weighted by answers, to calm single-day jumps. */
function smooth(series: SeriesDay[], id: string) {
  return series.map((_, i) => {
    const window = series.slice(Math.max(0, i - 2), i + 1);
    const total = window.reduce((n, d) => n + d.answers, 0);
    return window.reduce((n, d) => n + (d.share[id] ?? 0) * d.answers, 0) / total;
  });
}

export const TrendChart = ({ series, brands }: { series: SeriesDay[]; brands: BrandStats[] }) => {
  const palette = usePalette();
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // A brand keeps its slot, and so its color, until it is switched off.
  const [slots, setSlots] = useState<Record<string, number>>(() => {
    const own = brands.filter((b) => b.isOwn);
    const rivals = brands.filter((b) => !b.isOwn).sort((a, b) => (b.visibility ?? 0) - (a.visibility ?? 0));
    return Object.fromEntries([...own, ...rivals].slice(0, MAX_LINES).map((b, i) => [b.id, i]));
  });
  const shown = brands.filter((b) => slots[b.id] !== undefined);
  const lines = useMemo(
    () => shown.map((b) => ({ brand: b, color: palette.series[slots[b.id]], values: smooth(series, b.id) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [series, slots, palette, brands]
  );
  const toggle = (id: string) =>
    setSlots((old) => {
      const next = { ...old };
      if (next[id] !== undefined) {
        delete next[id];
        return next;
      }
      const free = [0, 1, 2, 3, 4].find((i) => !Object.values(old).includes(i));
      if (free !== undefined) next[id] = free;
      return next;
    });
  const full = shown.length >= MAX_LINES;

  const times = series.map((d) => new Date(`${d.day}T12:00:00`).getTime());
  const w = Math.max(width, 260);
  const spread = times[times.length - 1] - times[0] || 1;
  const x = (i: number) => (series.length === 1 ? (M.left + w - M.right) / 2 : M.left + ((times[i] - times[0]) / spread) * (w - M.left - M.right));
  const y = (v: number) => M.top + (1 - v) * (H - M.top - M.bottom);
  const path = (values: number[]) => `M${values.map((v, i) => `${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}`;
  const ticks = [...new Set((w < 480 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((f) => Math.round(f * (series.length - 1))))];

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setHover(series.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0));
  };

  return (
    <>
      <Plot ref={ref}>
        {width > 0 && (
          <svg
            viewBox={`0 0 ${w} ${H}`}
            height={H}
            role="img"
            aria-label="Line chart: share of answers naming each brand by day. The Competitors page lists the same brands as a table."
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((v) => (
              <g key={v}>
                <line x1={M.left} x2={w - M.right} y1={y(v)} y2={y(v)} stroke="currentColor" opacity={v ? 0.1 : 0.3} />
                <text x={M.left - 8} y={y(v) + 4} textAnchor="end">
                  {percent(v)}
                </text>
              </g>
            ))}
            {ticks.map((i) => (
              <text key={i} x={x(i)} y={H - 6} textAnchor={series.length === 1 ? 'middle' : i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}>
                {dayLabel(series[i].day)}
              </text>
            ))}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} stroke="currentColor" opacity={0.35} />}
            {lines
              .filter((l) => l.brand.isOwn && series.length > 1)
              .map((l) => (
                <path key="area" d={`${path(l.values)}L${x(series.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} fill={l.color} opacity={0.1} />
              ))}
            {[...lines].reverse().map((l) => (
              <g key={l.brand.id}>
                <path d={path(l.values)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {[...new Set([series.length - 1, hover ?? series.length - 1])].map((i) => (
                  <PointMark key={i} cx={x(i)} cy={y(l.values[i] ?? 0)} r={4.5} fill={l.color} />
                ))}
              </g>
            ))}
          </svg>
        )}
        {hover !== null && series[hover] && (
          <Tip style={x(hover) > w / 2 ? { right: w - x(hover) + 12 } : { left: x(hover) + 12 }}>
            <b>{dayLabel(series[hover].day)}</b> <Muted>{series[hover].answers} answers</Muted>
            {[...lines]
              .sort((a, b) => b.values[hover] - a.values[hover])
              .map((l) => (
                <div key={l.brand.id}>
                  <Dot $color={l.color} />
                  {l.brand.name}
                  <em>{percent(l.values[hover])}</em>
                </div>
              ))}
          </Tip>
        )}
      </Plot>
      <Chips>
        {brands.map((b) => {
          const on = slots[b.id] !== undefined;
          return (
            <button key={b.id} type="button" aria-pressed={on} disabled={!on && full} title={!on && full ? 'Switch one off first' : undefined} onClick={() => toggle(b.id)}>
              <Dot $color={on ? palette.series[slots[b.id]] : 'rgba(128, 128, 150, 0.45)'} />
              {b.name}
            </button>
          );
        })}
      </Chips>
    </>
  );
};

const PointMark = styled.circle`
  stroke: ${({ theme }) => (theme as any).colors.neutral0};
  stroke-width: 2px;
`;
