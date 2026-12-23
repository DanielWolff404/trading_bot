"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import type { Stock } from "@/lib/ibkr/market-types";
import { panel } from "./MarketWorkspace";
import { request, button, muted, type Dashboard, type ProgressData } from "./workspaces/shared";

const HistoricalDataCenter = dynamic(() => import("./workspaces/HistoricalDataCenter"));
const Quantitative = dynamic(() => import("./workspaces/Quantitative"));
const LearningCenter = dynamic(() => import("./workspaces/LearningCenter").then((module) => module.LearningCenter));
const KnowledgeBase = dynamic(() => import("./workspaces/KnowledgeBase").then((module) => module.KnowledgeBase));
const StrategyBuilder = dynamic(() => import("./workspaces/Strategies").then((module) => module.StrategyBuilder));
const StrategyLibrary = dynamic(() => import("./workspaces/Strategies").then((module) => module.StrategyLibrary));
const Research = dynamic(() => import("./workspaces/Research").then((module) => module.Research));
const HistorySync = dynamic(() => import("./workspaces/Research").then((module) => module.HistorySync));
const SavedRun = dynamic(() => import("./workspaces/Research").then((module) => module.SavedRun));
const Scanner = dynamic(() => import("./workspaces/Research").then((module) => module.Scanner));
const RiskManagement = dynamic(() => import("./workspaces/Research").then((module) => module.RiskManagement));
const Journal = dynamic(() => import("./workspaces/Research").then((module) => module.Journal));

export const learningPages = ["Historical Data Center", "Quantitative Intelligence", "Knowledge Base", "Learning Center", "Strategy Builder", "Strategy Library", "AI Analysis", "Backtesting", "Market Scanner", "Risk Management", "Trading Journal"] as const;
type Page = typeof learningPages[number];

type WorkspaceData = {
  progress: ProgressData;
  knowledge: Pick<Dashboard, "findings" | "knowledge">;
  builder: Pick<Dashboard, "findings" | "strategies">;
  library: Pick<Dashboard, "findings" | "strategies" | "runs">;
  backtest: Pick<Dashboard, "findings" | "strategies" | "runs">;
  analysis: Pick<Dashboard, "findings" | "strategies">;
  scanner: Pick<Dashboard, "strategies">;
  journal: Pick<Dashboard, "runs">;
};

export function LearningWorkspace({ page, stock, watchlist }: { page: Page; stock: Stock | null; watchlist: Stock[] }) {
  switch (page) {
    case "Historical Data Center": return <HistoricalDataCenter />;
    case "Quantitative Intelligence": return <Quantitative />;
    case "Learning Center": return <Workspace view="progress">{(data) => <LearningCenter data={data} />}</Workspace>;
    case "Knowledge Base": return <Workspace view="knowledge">{(data) => <KnowledgeBase data={data} />}</Workspace>;
    case "Strategy Builder": return <Workspace view="builder">{(data) => <StrategyBuilder {...data} />}</Workspace>;
    case "Strategy Library": return <Workspace view="library">{(data) => <StrategyLibrary {...data} />}</Workspace>;
    case "Market Scanner": return <Workspace view="scanner">{({ strategies }) =>
      <Scanner strategies={strategies} watchlist={watchlist} />}</Workspace>;
    case "Risk Management": return <RiskManagement />;
    case "Trading Journal": return <Workspace view="journal">{({ runs }) => <Journal runs={runs} />}</Workspace>;
    case "AI Analysis":
    case "Backtesting": return <Workspace view={page === "Backtesting" ? "backtest" : "analysis"}>{(data) => <>
      {page === "Backtesting" && <HistorySync key={stock?.conId} stock={stock} />}
      <Research key={stock?.conId} page={page} stock={stock} findings={data.findings}
        strategies={data.strategies.filter(({ draftSourceId, archivedAt }) => !draftSourceId && !archivedAt)} />
      {"runs" in data && <section className={panel}>
        <h2 className="mb-3 font-semibold">Saved backtests</h2>
        {!data.runs.length && <p className={muted}>No simulations saved.</p>}
        {data.runs.map((run) => <SavedRun key={run.id} run={run} />)}
      </section>}
    </>}</Workspace>;
  }
}

function Workspace<View extends keyof WorkspaceData>({ view, children }: {
  view: View; children: (data: WorkspaceData[View]) => ReactNode;
}) {
  const query = useQuery({
    queryKey: ["learning", view], queryFn: () => request<WorkspaceData[View]>(undefined, `?view=${view}`), retry: false,
    refetchInterval: (view === "knowledge" || view === "builder") ? 15_000 : view === "progress" ? 5_000 : false,
  });
  if (!query.data && query.isPending) return <p role="status" className={muted}>Loading workspace…</p>;
  if (!query.data) return <div role="alert" className={panel}>
    <p className="mb-3 text-sm text-amber-300">{query.error?.message}</p>
    <button className={button} onClick={() => void query.refetch()}>Retry</button>
  </div>;
  return <div className="grid gap-4">
    {query.isError && <p role="alert" className="text-sm text-amber-300">{query.error.message} Showing the last loaded data.</p>}
    {children(query.data)}
  </div>;
}
