import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import {
  DOMAIN_LENGTH,
  NX,
  SPRING_A_INDEX,
  SPRING_B_INDEX,
  SPRING_ELEV,
  Z_AQUITARD_TOP,
  Z_CONFINED_TOP,
  type HydroRun,
} from "../hydro/types";
import { indexFromX, rateToLph, surfaceElevation, xCenter } from "../hydro/model";
import { upperWaterTable } from "../hydro/diagnostics";

const VIEW_W = 1060;
const VIEW_H = 620;
const M = { left: 62, right: 30, top: 42, bottom: 70 };
const PLOT_W = VIEW_W - M.left - M.right;
const PLOT_H = VIEW_H - M.top - M.bottom;
const Z_MAX = 9;

const sx = (x: number): number => M.left + (x / DOMAIN_LENGTH) * PLOT_W;
const sy = (z: number): number => M.top + ((Z_MAX - z) / Z_MAX) * PLOT_H;
const columnWidthPx = (0.25 / DOMAIN_LENGTH) * PLOT_W;

interface ProfileViewProps {
  run: HydroRun;
  frameIndex: number;
  selectedIndex: number;
  mode: "inspect" | "cut";
  showHead: boolean;
  showSaturation: boolean;
  showArrows: boolean;
  onSelectColumn: (index: number) => void;
  onPickCutColumn: (index: number) => void;
}

function pathFromPoints(points: Array<[number, number]>): string {
  return points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

function bandPath(topZ: number[], bottomZ: number[]): string {
  const top = topZ.map((z, i) => [sx((i + 0.5) * 0.25), sy(z)] as [number, number]);
  const bottom = bottomZ
    .map((z, i) => [sx((i + 0.5) * 0.25), sy(z)] as [number, number])
    .reverse();
  return `${pathFromPoints(top)} ${pathFromPoints(bottom).replace("M", "L")} Z`;
}

function EdgeBandPath({ top, bottom, fill, opacity = 1, stroke }: {
  top: number[];
  bottom: number[];
  fill: string;
  opacity?: number;
  stroke?: string;
}) {
  const topPoints = top.map((z, i) => [sx(i * 0.25), sy(z)] as [number, number]);
  const bottomPoints = bottom.map((z, i) => [sx(i * 0.25), sy(z)] as [number, number]).reverse();
  const d = `${pathFromPoints(topPoints)} ${pathFromPoints(bottomPoints).replace("M", "L")} Z`;
  return <path d={d} fill={fill} opacity={opacity} stroke={stroke} strokeWidth={1.2} />;
}

function VerticalArrow({
  x,
  zHigh,
  zLow,
  color,
  width = 2,
  opacity = 0.9,
  markerId,
}: {
  x: number;
  zHigh: number;
  zLow: number;
  color: string;
  width?: number;
  opacity?: number;
  markerId: string;
}) {
  return (
    <line
      x1={x}
      y1={sy(zHigh)}
      x2={x}
      y2={sy(zLow)}
      stroke={color}
      strokeWidth={width}
      opacity={opacity}
      markerEnd={`url(#${markerId})`}
      strokeLinecap="round"
    />
  );
}

function directionLength(rate: number, max = 0.75): number {
  return 0.16 + Math.min(max, Math.abs(rate) * 0.55);
}

export function ProfileView({
  run,
  frameIndex,
  selectedIndex,
  mode,
  showHead,
  showSaturation,
  showArrows,
  onSelectColumn,
  onPickCutColumn,
}: ProfileViewProps) {
  const frame = run.frames[Math.min(frameIndex, run.frames.length - 1)];
  const state = frame.state;
  const g = run.geometry;
  const cfg = run.config;
  const edgeSurface = g.edgeX.map((x) => surfaceElevation(x));
  const cutIndex = cfg.cutIndex;
  const actualCutIndices = state.cuts.map((cut, i) => (cut ? i : -1)).filter((i) => i >= 0);
  const plannedCut = cfg.cutEnabled && !state.cuts[cutIndex];

  const handleClick = (event: ReactMouseEvent<SVGSVGElement>) => {
    const svg = event.currentTarget;
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return;
    const local = point.matrixTransform(ctm.inverse());
    const xModel = ((local.x - M.left) / PLOT_W) * DOMAIN_LENGTH;
    const index = indexFromX(xModel);
    if (mode === "cut") onPickCutColumn(index);
    else onSelectColumn(index);
  };

  const headLine = (layerIndex: number, color: string, dash?: string) =>
    pathFromPoints(g.x.map((x, i) => [sx(x), sy(state.head[layerIndex][i])]));

  const waterTable = g.x.map((_, i) => upperWaterTable(state, g, i));
  const waterSaturationPath = bandPath(waterTable, Array(NX).fill(g.bottom.upper));
  const pondPath = (() => {
    const ground = g.surface.map((z, i) => [sx(g.x[i]), sy(z)] as [number, number]);
    const top = g.surface
      .map((z, i) => [sx(g.x[i]), sy(z + state.pond[i])] as [number, number])
      .reverse();
    return `${pathFromPoints(ground)} ${pathFromPoints(top).replace("M", "L")} Z`;
  })();

  const arrowColumns = Array.from(
    new Set([
      ...Array.from({ length: NX }, (_, i) => (i % 6 === 0 ? i : -1)).filter((i) => i >= 0),
      selectedIndex,
      cutIndex,
      SPRING_A_INDEX,
      SPRING_B_INDEX,
    ]),
  );

  const cutLabelPosition = (i: number): { x: number; y: number; anchor: "start" | "middle" | "end" } => {
    const x = sx(xCenter(i));
    // Near the two springs, keep the tag inside the interlayer band to avoid the spring labels.
    if (i >= 24 && i <= 40) {
      const right = i < NX - 8;
      return {
        x: x + (right ? columnWidthPx / 2 + 9 : -columnWidthPx / 2 - 9),
        y: sy(3.82) + 4,
        anchor: right ? "start" : "end",
      };
    }
    return { x, y: sy(g.surface[i]) - 10, anchor: "middle" };
  };

  const springData = [
    { index: SPRING_A_INDEX, label: "泉 A · 上游承压", rate: state.last.springARate, color: "#1d4ed8", source: "confined" },
    { index: SPRING_B_INDEX, label: "泉 B · 当地雨水", rate: state.last.springBRate, color: "#0284c7", source: "upper" },
  ];

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className={`profile-svg ${mode === "cut" ? "cut-cursor" : "inspect-cursor"}`}
      onClick={handleClick}
      role="img"
      aria-label="A-A prime 山脚到河槽多层剖面，显示地层、水头、饱和范围、泉口和层间交换方向"
    >
      <defs>
        <linearGradient id="skyGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8f5ff" />
          <stop offset="72%" stopColor="#f7f1df" />
          <stop offset="100%" stopColor="#efe4c8" />
        </linearGradient>
        <pattern id="baseHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="10" height="10" fill="#667085" />
          <line x1="0" y1="0" x2="0" y2="10" stroke="#475467" strokeWidth="2" />
        </pattern>
        <pattern id="cutHatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill="rgba(249,115,22,0.22)" />
          <line x1="0" y1="0" x2="0" y2="8" stroke="#ea580c" strokeWidth="2" />
        </pattern>
        <marker id="arrowCyan" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 0 0 L 12 6 L 0 12 z" fill="#0891b2" />
        </marker>
        <marker id="arrowOrange" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="13" markerHeight="13" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 0 0 L 12 6 L 0 12 z" fill="#ea580c" />
        </marker>
        <marker id="arrowBlue" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">
          <path d="M 0 0 L 12 6 L 0 12 z" fill="#0369a1" />
        </marker>
        <filter id="labelShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#0f172a" floodOpacity="0.18" />
        </filter>
      </defs>

      <rect x={M.left} y={M.top} width={PLOT_W} height={PLOT_H} fill="url(#skyGradient)" rx="10" />

      {/* Elevation grid and axes */}
      {[0, 2, 4, 6, 8].map((z) => (
        <g key={`z-${z}`}>
          <line x1={M.left} x2={VIEW_W - M.right} y1={sy(z)} y2={sy(z)} stroke="#1f2937" strokeOpacity="0.12" strokeDasharray="4 6" />
          <text x={M.left - 10} y={sy(z) + 4} textAnchor="end" className="svg-axis-text">{z}</text>
        </g>
      ))}
      {[0, 2, 4, 6, 8, 10, 12].map((x) => (
        <g key={`x-${x}`}>
          <line x1={sx(x)} x2={sx(x)} y1={M.top} y2={VIEW_H - M.bottom} stroke="#1f2937" strokeOpacity="0.07" />
          <text x={sx(x)} y={VIEW_H - M.bottom + 24} textAnchor="middle" className="svg-axis-text">{x}</text>
        </g>
      ))}
      <line x1={M.left} x2={VIEW_W - M.right} y1={sy(0)} y2={sy(0)} stroke="#334155" strokeWidth="1.4" />
      <line x1={M.left} x2={M.left} y1={M.top} y2={sy(0)} stroke="#334155" strokeWidth="1.4" />
      <text x={M.left + PLOT_W / 2} y={VIEW_H - 18} textAnchor="middle" className="svg-axis-title">剖面距离 x (m)：上游山体 → 河槽</text>
      <text x={20} y={M.top + PLOT_H / 2} textAnchor="middle" className="svg-axis-title" transform={`rotate(-90 20 ${M.top + PLOT_H / 2})`}>高程 z (m)</text>

      {/* Stratigraphy */}
      <EdgeBandPath top={Array(NX + 1).fill(1.15)} bottom={Array(NX + 1).fill(0)} fill="url(#baseHatch)" stroke="#475467" />
      <EdgeBandPath top={Array(NX + 1).fill(Z_CONFINED_TOP)} bottom={Array(NX + 1).fill(1.15)} fill={cfg.layers.confined.color} opacity={0.82} stroke="#8a5a24" />
      <EdgeBandPath top={Array(NX + 1).fill(Z_AQUITARD_TOP)} bottom={Array(NX + 1).fill(Z_CONFINED_TOP)} fill={cfg.layers.aquitard.color} opacity={0.88} stroke="#5f442e" />
      <EdgeBandPath top={edgeSurface} bottom={Array(NX + 1).fill(Z_AQUITARD_TOP)} fill={cfg.layers.upper.color} opacity={0.86} stroke="#9a7438" />

      {/* Saturated zones */}
      {showSaturation && (
        <g>
          <EdgeBandPath top={Array(NX + 1).fill(Z_CONFINED_TOP)} bottom={Array(NX + 1).fill(1.15)} fill="#1d4ed8" opacity={0.16} />
          <EdgeBandPath top={Array(NX + 1).fill(Z_AQUITARD_TOP)} bottom={Array(NX + 1).fill(Z_CONFINED_TOP)} fill="#6d28d9" opacity={0.13} />
          <path d={waterSaturationPath} fill="#0284c7" opacity={0.30} />
          <path d={pathFromPoints(g.x.map((x, i) => [sx(x), sy(waterTable[i])]))} fill="none" stroke="#0369a1" strokeWidth="2.2" />
        </g>
      )}

      {/* Cut and selected column */}
      {selectedIndex >= 0 && (
        <rect
          x={sx(xCenter(selectedIndex)) - columnWidthPx / 2}
          y={M.top}
          width={columnWidthPx}
          height={PLOT_H}
          fill="#0ea5e9"
          opacity={0.08}
          pointerEvents="none"
        />
      )}
      {actualCutIndices.map((i) => (
        <g key={`cut-${i}`} pointerEvents="none">
          <rect
            x={sx(xCenter(i)) - columnWidthPx / 2}
            y={sy(Z_AQUITARD_TOP)}
            width={columnWidthPx}
            height={sy(Z_CONFINED_TOP) - sy(Z_AQUITARD_TOP)}
            fill="url(#cutHatch)"
            stroke="#ea580c"
            strokeWidth="2.4"
            strokeDasharray="6 4"
          />
          <line x1={sx(xCenter(i))} x2={sx(xCenter(i))} y1={sy(g.surface[i])} y2={sy(Z_CONFINED_TOP)} stroke="#ea580c" strokeWidth="2" strokeDasharray="5 5" />
          {(() => {
            const label = cutLabelPosition(i);
            return (
              <text x={label.x} y={label.y} textAnchor={label.anchor} className="svg-cut-label">
                开挖贯通
              </text>
            );
          })()}
        </g>
      ))}
      {plannedCut && (
        <g pointerEvents="none" opacity={mode === "cut" ? 1 : 0.72}>
          <line x1={sx(xCenter(cutIndex))} x2={sx(xCenter(cutIndex))} y1={sy(g.surface[cutIndex])} y2={sy(Z_CONFINED_TOP)} stroke="#ea580c" strokeWidth="2" strokeDasharray="4 6" />
          <rect
            x={sx(xCenter(cutIndex)) - columnWidthPx / 2}
            y={sy(Z_AQUITARD_TOP)}
            width={columnWidthPx}
            height={sy(Z_CONFINED_TOP) - sy(Z_AQUITARD_TOP)}
            fill="none"
            stroke="#ea580c"
            strokeWidth="2"
            strokeDasharray="7 5"
          />
          {(() => {
            const label = cutLabelPosition(cutIndex);
            return (
              <text x={label.x} y={label.y} textAnchor={label.anchor} className="svg-cut-label">
                预定开挖点
              </text>
            );
          })()}
        </g>
      )}

      {/* Terrain surface and surface water */}
      <path d={pathFromPoints(edgeSurface.map((z, i) => [sx(g.edgeX[i]), sy(z)]))} fill="none" stroke="#4b3621" strokeWidth="3.2" strokeLinejoin="round" />
      <path d={pondPath} fill="#1d9bf0" opacity={0.68} />
      <path
        d={pathFromPoints(g.surface.map((z, i) => [sx(g.x[i]), sy(z + state.pond[i])]))}
        fill="none"
        stroke="#0369a1"
        strokeWidth="1.8"
      />

      {/* Hydraulic head lines */}
      {showHead && (
        <g fill="none" strokeLinecap="round">
          <path d={headLine(0, "#075985")} stroke="#075985" strokeWidth="2.4" />
          <path d={headLine(1, "#7c3aed")} stroke="#7c3aed" strokeWidth="2.1" strokeDasharray="7 5" />
          <path d={headLine(2, "#1d4ed8")} stroke="#1d4ed8" strokeWidth="2.4" />
        </g>
      )}

      {/* Natural conduit to spring A and equal-elevation guide */}
      <line x1={sx(xCenter(SPRING_A_INDEX))} x2={sx(xCenter(SPRING_B_INDEX))} y1={sy(SPRING_ELEV)} y2={sy(SPRING_ELEV)} stroke="#0f766e" strokeWidth="1.4" strokeDasharray="3 6" opacity="0.75" />
      <text x={(sx(xCenter(SPRING_A_INDEX)) + sx(xCenter(SPRING_B_INDEX))) / 2} y={sy(SPRING_ELEV) - 12} textAnchor="middle" className="svg-guide-label">双泉同高程 z = 5.40 m</text>
      <path
        d={`M ${sx(xCenter(SPRING_A_INDEX))} ${sy(2.25)} C ${sx(xCenter(SPRING_A_INDEX)) - 16} ${sy(3.0)}, ${sx(xCenter(SPRING_A_INDEX)) + 14} ${sy(4.25)}, ${sx(xCenter(SPRING_A_INDEX))} ${sy(SPRING_ELEV)}`}
        fill="none"
        stroke="#0ea5e9"
        strokeWidth="3"
        strokeDasharray="2 8"
        strokeLinecap="round"
        opacity="0.95"
      />
      <text x={sx(xCenter(SPRING_A_INDEX)) - 12} y={sy(3.75)} textAnchor="end" className="svg-conduit-label">天然泉脉 TL-01</text>

      {/* Exchange arrows */}
      {showArrows && (
        <g>
          {arrowColumns.map((i) => {
            const surfaceRate = state.last.surfaceExchangeRate[i] ?? 0;
            const v01 = state.last.v01Rate[i] ?? 0;
            const v12 = state.last.v12Rate[i] ?? 0;
            const cutRate = state.last.cutRate[i] ?? 0;
            const arrows: ReactNode[] = [];
            if (Math.abs(surfaceRate) > 0.01) {
              const len = directionLength(surfaceRate, 0.45);
              const midZ = g.surface[i] + 0.05;
              const down = surfaceRate > 0;
              arrows.push(
                <VerticalArrow
                  key={`surf-${i}`}
                  x={sx(xCenter(i)) + (i % 4 === 0 ? -7 : 0)}
                  zHigh={down ? midZ + len / 2 : midZ - len / 2}
                  zLow={down ? midZ - len / 2 : midZ + len / 2}
                  color="#0e7490"
                  width={1.6 + Math.min(2, Math.abs(surfaceRate) * 2)}
                  markerId="arrowCyan"
                />,
              );
            }
            if (Math.abs(v01) > 0.01 && !state.cuts[i]) {
              const len = directionLength(v01);
              const mid = Z_AQUITARD_TOP;
              const down = v01 > 0;
              arrows.push(
                <VerticalArrow
                  key={`v01-${i}`}
                  x={sx(xCenter(i)) + 7}
                  zHigh={down ? mid + len / 2 : mid - len / 2}
                  zLow={down ? mid - len / 2 : mid + len / 2}
                  color="#0891b2"
                  width={1.5 + Math.min(2.2, Math.abs(v01) * 5)}
                  markerId="arrowCyan"
                />,
              );
            }
            if (Math.abs(v12) > 0.01 && !state.cuts[i]) {
              const len = directionLength(v12);
              const mid = Z_CONFINED_TOP;
              const down = v12 > 0;
              arrows.push(
                <VerticalArrow
                  key={`v12-${i}`}
                  x={sx(xCenter(i)) - 7}
                  zHigh={down ? mid + len / 2 : mid - len / 2}
                  zLow={down ? mid - len / 2 : mid + len / 2}
                  color="#0e7490"
                  width={1.5 + Math.min(2.2, Math.abs(v12) * 5)}
                  markerId="arrowCyan"
                />,
              );
            }
            if (state.cuts[i] && Math.abs(cutRate) > 0.003) {
              const len = 0.9;
              const mid = (Z_AQUITARD_TOP + Z_CONFINED_TOP) / 2;
              const down = cutRate > 0;
              arrows.push(
                <VerticalArrow
                  key={`cut-arrow-${i}`}
                  x={sx(xCenter(i))}
                  zHigh={down ? mid + len / 2 : mid - len / 2}
                  zLow={down ? mid - len / 2 : mid + len / 2}
                  color="#ea580c"
                  width={4.2}
                  markerId="arrowOrange"
                />,
              );
            }
            return <g key={`arrows-${i}`}>{arrows}</g>;
          })}
          {springData.map((spring) => {
            const x = sx(xCenter(spring.index));
            const y = sy(SPRING_ELEV);
            const flowPx = 18 + Math.min(34, rateToLph(spring.rate) * 1.4);
            return (
              <line
                key={`spring-arrow-${spring.index}`}
                x1={x + 8}
                y1={y + 2}
                x2={x + flowPx}
                y2={y + 18}
                stroke={spring.color}
                strokeWidth={2 + Math.min(4, rateToLph(spring.rate) * 0.18)}
                markerEnd="url(#arrowBlue)"
                opacity={spring.rate > 0.001 ? 0.95 : 0.25}
              />
            );
          })}
        </g>
      )}

      {/* Spring mouths and labels */}
      {springData.map((spring) => {
        const x = sx(xCenter(spring.index));
        const y = sy(SPRING_ELEV);
        const lph = rateToLph(spring.rate);
        const labelX = spring.index === SPRING_A_INDEX ? x - 18 : x + 18;
        const anchor = spring.index === SPRING_A_INDEX ? "end" : "start";
        return (
          <g key={`spring-${spring.index}`} filter="url(#labelShadow)">
            <circle cx={x} cy={y} r="9" fill="#ffffff" stroke={spring.color} strokeWidth="3" />
            <circle cx={x} cy={y} r="4.2" fill={spring.color} />
            <text x={labelX} y={y - 30} textAnchor={anchor} className="svg-spring-title" fill={spring.color}>
              {spring.label}
            </text>
            <text x={labelX} y={y - 12} textAnchor={anchor} className="svg-spring-flow" fill={spring.color}>
              {lph > 0.05 ? `${lph.toFixed(1)} L/h` : "近干涸"}
            </text>
          </g>
        );
      })}

      {/* In-map layer and river labels */}
      <text x={M.left + 14} y={sy(0.58)} className="svg-layer-label">不透水底板</text>
      <text x={M.left + 14} y={sy(2.25)} className="svg-layer-label" fill="#fff7ed">上游承压砂层</text>
      <text x={M.left + 14} y={sy(3.82)} className="svg-layer-label" fill="#fff7ed">弱透水夹水层</text>
      <text x={M.left + 14} y={sy(6.55)} className="svg-layer-label">表层透水砂层</text>
      <text x={sx(11.15)} y={sy(5.02)} textAnchor="middle" className="svg-river-label">河槽</text>
      <text x={sx(11.15)} y={sy(4.78)} textAnchor="middle" className="svg-river-stage">
        水位 {(g.surface[NX - 2] + state.pond[NX - 2]).toFixed(2)} m
      </text>

      {/* Click capture layer */}
      <rect x={M.left} y={M.top} width={PLOT_W} height={PLOT_H} fill="transparent" />
    </svg>
  );
}
