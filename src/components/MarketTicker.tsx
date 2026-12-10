"use client";

import React from "react";
import { MarketFeed } from "@/lib/markets";

interface MarketTickerProps {
  initialFeed: MarketFeed;
}

export function MarketTicker({ initialFeed }: MarketTickerProps) {
  const quotes = initialFeed?.quotes ?? [];
  if (quotes.length === 0) return null;

  const items = [...quotes, ...quotes];

  return (
    <div className="w-full overflow-hidden bg-[#141414] text-white border-b border-[#262626] py-2 select-none">
      <div className="dnp-ticker-track items-center gap-6 px-4">
        {items.map((q, idx) => {
          const isUp = q.change >= 0;
          return (
            <div
              key={`${q.symbol}-${idx}`}
              className="flex items-center gap-1.5 text-[11px] font-bold tracking-tight whitespace-nowrap"
            >
              <span className="text-white/70">{q.label}</span>
              <span className="text-white tabular-nums">
                {q.price.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
              </span>
              <span
                className={`tabular-nums ${
                  isUp ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {isUp ? "▲" : "▼"} {Math.abs(q.changePercent).toFixed(2)}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
