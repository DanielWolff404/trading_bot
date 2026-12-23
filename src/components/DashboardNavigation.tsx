"use client";

import { useEffect, useState } from "react";
import {
  BookOpen, GraduationCap, ListChecks, LibraryBig, Bot, CandlestickChart, LineChart, Clock3, Crosshair,
  LayoutDashboard, ChevronDown, Menu, Settings, ShieldCheck, Sparkles, Star, Wallet,
} from "lucide-react";

const groups = [
  ["Workspace", [["Overview", LayoutDashboard], ["Markets", CandlestickChart], ["Watchlist", Star], ["Portfolio", Wallet]]],
  ["Learning & Knowledge", [["Learning Center", GraduationCap], ["Knowledge Base", BookOpen]]],
  ["Strategy & Research", [["Historical Data Center", LibraryBig], ["Quantitative Intelligence", LineChart], ["Strategy Builder", ListChecks], ["Strategy Library", LibraryBig], ["Backtesting", LineChart], ["Market Scanner", Crosshair], ["AI Analysis", Sparkles]]],
  ["Trading", [["Shadow Trading", LineChart], ["Trading Bot", Bot], ["Risk Management", ShieldCheck], ["Trading Journal", BookOpen], ["Trade History", Clock3]]],
  ["System", [["Settings", Settings]]],
] as const;
export type DashboardPage = (typeof groups)[number][1][number][0];
const slug = (page: DashboardPage) => page.toLowerCase().replace(/ /g, "-");
export function readDashboardPage(): DashboardPage {
  const value = new URLSearchParams(location.search).get("page");
  if (value === "research-journal") return "Trading Journal";
  for (const [, entries] of groups) {
    for (const [label] of entries) if (slug(label) === value) return label;
  }
  return "Overview";
}
const navigationKey = "ghost.navigation.v1";

export function DashboardNavigation({ page, connected, onNavigate }: {
  page: DashboardPage; connected: boolean; onNavigate: (page: DashboardPage) => void;
}) {
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(navigationKey) ?? "[]");
      if (Array.isArray(value)) setCollapsed(value.filter((item): item is string => typeof item === "string"));
    } catch { /* Navigation still works without storage. */ }
  }, []);

  function toggleGroup(group: string) {
    const next = collapsed.includes(group) ? collapsed.filter((item) => item !== group) : [...collapsed, group];
    setCollapsed(next);
    try { localStorage.setItem(navigationKey, JSON.stringify(next)); } catch { /* Keep the current preference. */ }
  }

  useEffect(() => {
    const close = () => setMobileOpen(false);
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);

  return (
    <aside className="border-b border-slate-800 bg-[#0e1520] lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5 lg:py-7">
          <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-2 text-emerald-300"><Crosshair size={19} aria-hidden="true" /></div>
          <div className="whitespace-nowrap text-sm font-bold tracking-widest">GHØST <span className="font-medium tracking-normal text-slate-400">Trading</span></div>
        </div>
        <button type="button" className="mx-3 mb-2 flex items-center gap-2 rounded px-2 py-1 text-sm lg:hidden"
          aria-controls="dashboard-navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(!mobileOpen)}>
          <Menu size={18} aria-hidden="true" /> {page}
        </button>
        <nav id="dashboard-navigation" aria-label="Dashboard" className={`${mobileOpen ? "block" : "hidden"} max-h-[60vh] space-y-3 overflow-y-auto px-3 pb-3 lg:block lg:max-h-none`}>
          {groups.map(([group, entries], index) => {
            const open = !collapsed.includes(group);
            const id = `navigation-group-${index}`;
            return <div key={group}>
              <button type="button" aria-expanded={open} aria-controls={id} onClick={() => toggleGroup(group)}
                className="flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                {group}<ChevronDown size={14} className={open ? "" : "-rotate-90"} aria-hidden="true" />
              </button>
              <ul id={id} hidden={!open} className="space-y-0.5">
                {entries.map(([label, Icon]) => {
                  const href = label === "Overview" ? "/" : `/?page=${slug(label)}`;
                  return <li key={label}><a href={href} aria-current={page === label ? "page" : undefined}
                    onClick={(event) => {
                      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
                      event.preventDefault();
                      if (label !== page) window.history.pushState(null, "", href);
                      onNavigate(label);
                      setMobileOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm ${page === label ? "bg-emerald-400/10 font-medium text-emerald-200" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}>
                    <Icon size={16} aria-hidden="true" />{label}
                  </a></li>;
                })}
              </ul>
            </div>;
          })}
        </nav>
        <p className="mb-4 mt-auto flex flex-wrap items-center gap-2 px-5 pt-2 text-xs text-slate-400">
          <ShieldCheck size={16} className="text-emerald-400" aria-hidden="true" /> Orders disabled
          <span>· {connected ? "TWS connected" : "TWS disconnected"}</span>
        </p>
      </aside>
  );
}
