"use client";

import { useState } from "react";
import type { Candle } from "@/lib/ibkr/market-types";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 4 });

export function candleDate(time: string) {
  return time.length === 10 ? time : new Date(time).toLocaleString();
}

export function CandlestickChart({ bars, currency }: { bars: Candle[]; currency: string }) {
  const [offset, setOffset] = useState(0);
  const [windowSize, setWindowSize] = useState(60);
  const [focus, setFocus] = useState<string | null>(null);
  const count = Math.min(windowSize, bars.length);
  const maxOffset = bars.length - count;
  const end = bars.length - Math.min(offset, maxOffset);
  const visible = bars.slice(end - count, end);
  const active = visible.find((bar) => bar.time === focus) ?? visible[visible.length - 1];
  if (!active) return <p className="text-sm text-slate-400">IBKR returned no bars for this range.</p>;

  const high = Math.max(...visible.map((bar) => bar.high));
  const low = Math.min(...visible.map((bar) => bar.low));
  const padding = Math.max((high - low) * 0.06, high * 0.0001);
  const top = high + padding;
  const span = top - low + padding;
  const y = (price: number) => (top - price) / span * 100;
  const maxVolume = Math.max(1, ...visible.map((bar) => bar.volume ?? 0));

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs leading-6 text-slate-300">
          <span className="mr-3 block text-slate-400 sm:inline">{candleDate(active.time)}</span>
          O {number.format(active.open)} · H {number.format(active.high)} · L {number.format(active.low)} · C {number.format(active.close)}
          {active.volume === null ? "" : ` · Vol ${number.format(active.volume)}`}
        </p>
        <label className="text-xs text-slate-400">
          Bars in view
          <select value={windowSize} onChange={(event) => setWindowSize(Number(event.target.value))}
            className="ml-2 rounded border border-slate-700 bg-slate-900 p-1 text-slate-200">
            {[30, 60, 120, 260].map((size) => <option key={size}>{size}</option>)}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_5rem] gap-x-2">
        <div className="relative flex h-64 border-b border-slate-700 bg-[repeating-linear-gradient(to_bottom,transparent_0%,transparent_calc(25%-1px),#263246_calc(25%-1px),#263246_25%)]">
          {visible.map((bar) => {
            const color = bar.close >= bar.open ? "bg-emerald-400" : "bg-rose-400";
            return (
              <button key={bar.time} type="button" onPointerEnter={() => setFocus(bar.time)} onFocus={() => setFocus(bar.time)}
                onClick={() => setFocus(bar.time)} aria-pressed={bar.time === active.time}
                aria-label={`${candleDate(bar.time)}, close ${bar.close} ${currency}`}
                className={`relative min-w-0 flex-1 outline-none focus-visible:bg-slate-600/50 ${bar.time === active.time ? "bg-slate-700/40" : ""}`}>
                <span className={`pointer-events-none absolute left-1/2 w-px ${color}`}
                  style={{ top: `${y(bar.high)}%`, height: `${Math.max(0.35, y(bar.low) - y(bar.high))}%` }} />
                <span className={`pointer-events-none absolute left-[15%] right-[15%] rounded-[1px] ${color}`}
                  style={{ top: `${y(Math.max(bar.open, bar.close))}%`, height: `${Math.max(0.5, Math.abs(y(bar.open) - y(bar.close)))}%` }} />
              </button>
            );
          })}
        </div>
        <div className="flex flex-col justify-between text-right font-mono text-xs text-slate-400">
          {[0, 0.25, 0.5, 0.75, 1].map((part) => <span key={part}>{number.format(top - span * part)}</span>)}
        </div>
        <div className="flex h-12 items-end border-b border-slate-700" aria-hidden="true">
          {visible.map((bar) => (
            <div key={bar.time} className={`mx-px min-w-0 flex-1 ${bar.close >= bar.open ? "bg-emerald-400/40" : "bg-rose-400/40"}`}
              style={{ height: `${(bar.volume ?? 0) / maxVolume * 100}%` }} />
          ))}
        </div>
        <span className="self-end text-right text-xs text-slate-400">Volume</span>
      </div>
      <div className="mt-2 flex justify-between text-xs text-slate-400">
        <span>{candleDate(visible[0].time)}</span>
        <span>{candleDate(visible[visible.length - 1].time)}</span>
      </div>
      {maxOffset > 0 && (
        <label className="mt-4 flex items-center gap-3 text-xs text-slate-400">
          Pan history
          <input type="range" min={0} max={maxOffset} value={maxOffset - Math.min(offset, maxOffset)}
            onChange={(event) => setOffset(maxOffset - Number(event.target.value))} className="w-full accent-emerald-400" />
        </label>
      )}
    </div>
  );
}
