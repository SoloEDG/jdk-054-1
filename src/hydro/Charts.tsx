import type { MouseEvent as ReactMouseEvent } from "react";
import { rateToLph } from "./model";
import type { HydroRun } from "./types";

const CHART_W = 940;
const CHART_H = 340;
const X0 = 58;
const X1 = CHART_W - 20;
const T_MAX = 72;

const xTime = (time: number): number => X0 + (Math.min(T_MAX, Math.max(0, time)) / T_MAX) * (X1 - X0);

function timeFromEvent(event: ReactMouseEvent<SVGSVGElement>): number {
  const svg = event.currentTarget;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const ctm = svg.getScreenCTM();
  if (!ctm) return 0;
  const local = point.matrixTransform(ctm.inverse());
  return Math.min(T_MAX, Math.max(0, ((local.x - X0) / (X1 - X0)) * T_MAX));
}

function linePath(times: number[], values: number[], yScale: (value: number) => number): string {
  return times
    .map((t, i) => `${i === 0 ? "M" : "L"} ${xTime(t).toFixed(2)} ${yScale(values[i]).toFixed(2)}`)
    .join(" ");
}

function ChartMarkers({ run, cursorTime, heightTop, heightBottom }: {
  run: HydroRun;
  cursorTime: number;
  heightTop: number;
  heightBottom: number;
}) {
  const rainX = xTime(run.config.rainHours);
  const cutX = run.config.cutEnabled ? xTime(run.config.cutHour) : null;
  const cursorX = xTime(cursorTime);
  return (
    <g pointerEvents="none">
      <rect x={X0} y={heightTop} width={rainX - X0} height={heightBottom - heightTop} fill="#0ea5e9" opacity="0.07" />
      <line x1={rainX} x2={rainX} y1={heightTop} y2={heightBottom} stroke="#0284c7" strokeWidth="1.5" strokeDasharray="5 4" />
      <text x={rainX + 5} y={heightTop + 14} className="chart-marker-text" fill="#0369a1">停雨 {run.config.rainHours}h</text>
      {cutX !== null && (
        <>
          <line x1={cutX} x2={cutX} y1={heightTop} y2={heightBottom} stroke="#ea580c" strokeWidth="1.8" strokeDasharray="7 4" />
          <text x={cutX + 5} y={heightTop + 30} className="chart-marker-text" fill="#ea580c">开挖 {run.config.cutHour}h</text>
        </>
      )}
      <line x1={cursorX} x2={cursorX} y1={heightTop} y2={heightBottom} stroke="#111827" strokeWidth="1.2" opacity="0.55" />
    </g>
  );
}

export function SpringTailChart({
  run,
  frameIndex,
  onSeekTime,
}: {
  run: HydroRun;
  frameIndex: number;
  onSeekTime: (time: number) => void;
}) {
  const times = run.frames.map((f) => f.t);
  const a = run.frames.map((f) => rateToLph(f.state.last.springARate));
  const b = run.frames.map((f) => rateToLph(f.state.last.springBRate));
  const maxA = Math.max(2, ...a) * 1.12;
  const maxB = Math.max(0.6, ...b) * 1.22;
  const aTop = 38;
  const aBottom = 142;
  const bTop = 190;
  const bBottom = 292;
  const yA = (v: number) => aBottom - (v / maxA) * (aBottom - aTop);
  const yB = (v: number) => bBottom - (v / maxB) * (bBottom - bTop);
  const cursor = run.frames[Math.min(frameIndex, run.frames.length - 1)];
  const cursorA = rateToLph(cursor.state.last.springARate);
  const cursorB = rateToLph(cursor.state.last.springBRate);

  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="chart-svg"
      onClick={(event) => onSeekTime(timeFromEvent(event))}
      role="img"
      aria-label="两个同高程泉口停雨后流量尾迹对照图，点击可跳转时间"
    >
      {[0, 0.5, 1].map((ratio) => {
        const y = aBottom - ratio * (aBottom - aTop);
        return (
          <g key={`a-grid-${ratio}`}>
            <line x1={X0} x2={X1} y1={y} y2={y} stroke="#1f2937" strokeOpacity="0.12" />
            <text x={X0 - 8} y={y + 4} textAnchor="end" className="chart-axis-text">{(maxA * ratio).toFixed(1)}</text>
          </g>
        );
      })}
      {[0, 0.5, 1].map((ratio) => {
        const y = bBottom - ratio * (bBottom - bTop);
        return (
          <g key={`b-grid-${ratio}`}>
            <line x1={X0} x2={X1} y1={y} y2={y} stroke="#1f2937" strokeOpacity="0.12" />
            <text x={X0 - 8} y={y + 4} textAnchor="end" className="chart-axis-text">{(maxB * ratio).toFixed(1)}</text>
          </g>
        );
      })}
      {[0, 12, 24, 36, 48, 60, 72].map((t) => (
        <g key={`x-${t}`}>
          <line x1={xTime(t)} x2={xTime(t)} y1={bBottom} y2={bBottom + 5} stroke="#334155" />
          <text x={xTime(t)} y={bBottom + 22} textAnchor="middle" className="chart-axis-text">{t}</text>
        </g>
      ))}
      <text x={18} y={aTop + 8} className="chart-panel-label" fill="#1d4ed8">泉 A</text>
      <text x={18} y={bTop + 8} className="chart-panel-label" fill="#0284c7">泉 B</text>
      <text x={CHART_W - 18} y={CHART_H - 8} textAnchor="end" className="chart-axis-title">时间 t (h)；纵轴单位 L/h（两面板独立量程）</text>

      <ChartMarkers run={run} cursorTime={cursor.t} heightTop={aTop} heightBottom={bBottom} />

      <path d={linePath(times, a, yA)} fill="none" stroke="#1d4ed8" strokeWidth="2.8" strokeLinejoin="round" />
      <path d={linePath(times, b, yB)} fill="none" stroke="#0284c7" strokeWidth="2.8" strokeLinejoin="round" />
      <circle cx={xTime(cursor.t)} cy={yA(cursorA)} r="5" fill="#ffffff" stroke="#1d4ed8" strokeWidth="3" />
      <circle cx={xTime(cursor.t)} cy={yB(cursorB)} r="5" fill="#ffffff" stroke="#0284c7" strokeWidth="3" />
      <text x={X1 - 4} y={aTop - 8} textAnchor="end" className="chart-current" fill="#1d4ed8">A 当前 {cursorA.toFixed(2)} L/h</text>
      <text x={X1 - 4} y={bTop - 8} textAnchor="end" className="chart-current" fill="#0284c7">B 当前 {cursorB.toFixed(2)} L/h</text>
    </svg>
  );
}

interface BudgetSeries {
  key: string;
  label: string;
  color: string;
  get: (run: HydroRun, index: number) => number;
}

const BUDGET_SERIES: BudgetSeries[] = [
  { key: "rain", label: "降雨", color: "#0284c7", get: (run, i) => run.frames[i].state.budget.rain },
  { key: "up", label: "上游承压补给", color: "#1d4ed8", get: (run, i) => run.frames[i].state.budget.upstreamInflow },
  { key: "a", label: "泉 A", color: "#7c3aed", get: (run, i) => run.frames[i].state.budget.springA },
  { key: "b", label: "泉 B", color: "#0891b2", get: (run, i) => run.frames[i].state.budget.springB },
  { key: "out", label: "河槽出流", color: "#ea580c", get: (run, i) => run.frames[i].state.budget.surfaceOutflow },
  { key: "dS", label: "储水变化", color: "#16a34a", get: (run, i) => run.frames[i].state.budget.storageChange },
];

export function BudgetChart({
  run,
  frameIndex,
  onSeekTime,
}: {
  run: HydroRun;
  frameIndex: number;
  onSeekTime: (time: number) => void;
}) {
  const times = run.frames.map((f) => f.t);
  const values = BUDGET_SERIES.map((series) => run.frames.map((_, i) => series.get(run, i)));
  const maxY = Math.max(0.5, ...values.flat()) * 1.12;
  const top = 30;
  const bottom = 238;
  const y = (value: number) => bottom - (value / maxY) * (bottom - top);
  const cursor = run.frames[Math.min(frameIndex, run.frames.length - 1)];

  return (
    <svg
      viewBox={`0 0 ${CHART_W} 280`}
      className="chart-svg"
      onClick={(event) => onSeekTime(timeFromEvent(event))}
      role="img"
      aria-label="累计补排收支与储水变化曲线，点击可跳转时间"
    >
      {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
        const yy = bottom - ratio * (bottom - top);
        return (
          <g key={`grid-${ratio}`}>
            <line x1={X0} x2={X1} y1={yy} y2={yy} stroke="#1f2937" strokeOpacity="0.12" />
            <text x={X0 - 8} y={yy + 4} textAnchor="end" className="chart-axis-text">{(maxY * ratio).toFixed(1)}</text>
          </g>
        );
      })}
      {[0, 12, 24, 36, 48, 60, 72].map((t) => (
        <text key={t} x={xTime(t)} y={bottom + 22} textAnchor="middle" className="chart-axis-text">{t}</text>
      ))}
      <ChartMarkers run={run} cursorTime={cursor.t} heightTop={top} heightBottom={bottom} />
      {BUDGET_SERIES.map((series, i) => (
        <path
          key={series.key}
          d={linePath(times, values[i], y)}
          fill="none"
          stroke={series.color}
          strokeWidth={series.key === "dS" ? 2.2 : 2.5}
          strokeDasharray={series.key === "dS" ? "6 4" : undefined}
        />
      ))}
      <line x1={xTime(cursor.t)} x2={xTime(cursor.t)} y1={top} y2={bottom} stroke="#111827" strokeWidth="1.2" opacity="0.55" />
      <text x={X0} y={18} className="chart-axis-title">累计水量 (m³)</text>
    </svg>
  );
}

export function BudgetLegend() {
  return (
    <div className="chart-legend">
      {BUDGET_SERIES.map((series) => (
        <span key={series.key}>
          <i style={{ background: series.color }} />
          {series.label}
        </span>
      ))}
    </div>
  );
}
