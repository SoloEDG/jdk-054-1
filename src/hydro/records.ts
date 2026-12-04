import { nearestFrameIndex } from "./engine";
import { rateToLph } from "./model";
import { summarizeRun, type RunSummary } from "./diagnostics";
import type { HydroRun } from "./types";

export interface HydroRecord {
  recordType: string;
  schemaVersion: number;
  exportedAt: string;
  title: string;
  units: Record<string, string>;
  section: string;
  model: string;
  conservation: {
    equation: string;
    finalResidualM3: number;
    maxAbsResidualM3: number;
    storageReclassificationM3: number;
  };
  metrics: RunSummary;
  parameters: HydroRun["config"];
  geometry: {
    nx: number;
    dxM: number;
    profileWidthM: number;
    domainLengthM: number;
    xCentersM: number[];
    surfaceElevationM: number[];
    layerBottomM: Record<string, number>;
    layerThicknessM: Record<string, number[]>;
  };
  events: HydroRun["events"];
  unresolvedThinLayers: HydroRun["config"]["thinLayers"];
  sourceInterpretation: {
    springA: string;
    springBBeforeCut: string;
    springBAfterCut: string;
    excavation: string;
  };
  budgetFinal: HydroRun["frames"][number]["state"]["budget"];
  keyProfiles: Array<{
    timeHours: number;
    frameIndex: number;
    headM: number[][];
    pondDepthM: number[];
    saturation: number[][];
    verticalDownRateM3PerDay: { upperAquitard: number[]; aquitardConfined: number[]; cut: number[]; surface: number[] };
  }>;
  timeSeries: Array<Record<string, number>>;
}

function rowFromFrame(run: HydroRun, index: number): Record<string, number> {
  const frame = run.frames[index];
  const s = frame.state;
  const b = s.budget;
  return {
    time_h: Number(frame.t.toFixed(2)),
    rain_rate_m_per_day: Number(s.last.rainRateMPerDay.toFixed(6)),
    rain_cum_m3: Number(b.rain.toFixed(6)),
    upstream_inflow_cum_m3: Number(b.upstreamInflow.toFixed(6)),
    spring_A_cum_m3: Number(b.springA.toFixed(6)),
    spring_B_cum_m3: Number(b.springB.toFixed(6)),
    river_outlet_cum_m3: Number(b.surfaceOutflow.toFixed(6)),
    infiltration_net_cum_m3: Number(b.infiltration.toFixed(6)),
    infiltration_gross_cum_m3: Number(b.infiltrationGross.toFixed(6)),
    groundwater_to_surface_cum_m3: Number(b.groundToSurface.toFixed(6)),
    gw_to_river_net_cum_m3: Number(b.gwToRiver.toFixed(6)),
    gw_to_river_gross_cum_m3: Number(b.gwToRiverGross.toFixed(6)),
    river_recharge_gross_cum_m3: Number(b.riverRechargeGross.toFixed(6)),
    upper_to_aquitard_net_cum_m3: Number(b.v01Down.toFixed(6)),
    aquitard_to_confined_net_cum_m3: Number(b.v12Down.toFixed(6)),
    cut_upward_cum_m3: Number(b.cutUpward.toFixed(6)),
    storage_change_m3: Number(b.storageChange.toFixed(6)),
    storage_reclassification_m3: Number(b.storageReclassification.toFixed(6)),
    budget_residual_m3: Number(b.residual.toExponential(6)),
    q_spring_A_Lph: Number(rateToLph(s.last.springARate).toFixed(4)),
    q_spring_B_Lph: Number(rateToLph(s.last.springBRate).toFixed(4)),
    q_spring_A_m3_per_day: Number(s.last.springARate.toFixed(6)),
    q_spring_B_m3_per_day: Number(s.last.springBRate.toFixed(6)),
    q_infiltration_net_m3_per_day: Number(s.last.infiltrationRate.toFixed(6)),
    q_gw_river_net_m3_per_day: Number(s.last.gwToRiverRate.toFixed(6)),
    q_river_outlet_m3_per_day: Number(s.last.surfaceOutflowRate.toFixed(6)),
    q_upstream_m3_per_day: Number(s.last.upstreamRate.toFixed(6)),
  };
}

export function buildHydroRecord(run: HydroRun, exportedAt = new Date().toISOString()): HydroRecord {
  const maxResidual = Math.max(...run.frames.map((f) => Math.abs(f.state.budget.residual)));
  const keyTimes = [0, run.config.rainHours, Math.max(0, run.config.cutHour - 0.5), run.config.cutHour, run.config.cutHour + 0.5, run.config.cutHour + 6, 24, 36, run.config.totalHours];
  const keyProfiles = keyTimes.map((time) => {
    const frameIndex = nearestFrameIndex(run.frames, time);
    const frame = run.frames[frameIndex];
    const s = frame.state;
    const saturation = s.head.map((heads, layerIndex) =>
      heads.map((head, i) => {
        const layerIds = ["upper", "aquitard", "confined"] as const;
        const layer = layerIds[layerIndex];
        const bottom = run.geometry.bottom[layer];
        const thickness = run.geometry.thickness[layer][i];
        return Number(Math.max(0, Math.min(1, (head - bottom) / thickness)).toFixed(4));
      }),
    );
    return {
      timeHours: frame.t,
      frameIndex,
      headM: s.head.map((row) => row.map((v) => Number(v.toFixed(4)))),
      pondDepthM: s.pond.map((v) => Number(v.toFixed(5))),
      saturation,
      verticalDownRateM3PerDay: {
        upperAquitard: s.last.v01Rate.map((v) => Number(v.toFixed(5))),
        aquitardConfined: s.last.v12Rate.map((v) => Number(v.toFixed(5))),
        cut: s.last.cutRate.map((v) => Number(v.toFixed(5))),
        surface: s.last.surfaceExchangeRate.map((v) => Number(v.toFixed(5))),
      },
    };
  });

  return {
    recordType: "foot-of-hill-spring-profile-budget",
    schemaVersion: 1,
    exportedAt,
    title: "山脚双泉多层砂盘：补排收支、剖面水头与开挖演化记录",
    units: {
      length: "m",
      time: "h",
      volume: "m³",
      rate: "m³/day",
      dischargeDisplay: "L/h",
      hydraulicConductivity: "m/day",
    },
    section: "A–A′ 山脚—河槽纵剖面（单位宽度 1 m）",
    model:
      "三层有限体积多层剖面模型：表层透水砂、弱透水夹水层、上游承压砂层与不透水底板；含地表积水/入渗、表层汇流、河槽交换、两个同高程泉口、上游固定水头和开挖贯通带。",
    conservation: {
      equation: "Δ地下/地表储水 = 降雨 + 上游承压补给 − 泉A − 泉B − 河槽出流（开挖仅改变连通性）",
      finalResidualM3: run.frames.at(-1)!.state.budget.residual,
      maxAbsResidualM3: maxResidual,
      storageReclassificationM3: run.frames.at(-1)!.state.budget.storageReclassification,
    },
    metrics: summarizeRun(run),
    parameters: run.config,
    geometry: {
      nx: run.geometry.x.length,
      dxM: 0.25,
      profileWidthM: 1,
      domainLengthM: 12,
      xCentersM: run.geometry.x.map((v) => Number(v.toFixed(3))),
      surfaceElevationM: run.geometry.surface.map((v) => Number(v.toFixed(3))),
      layerBottomM: run.geometry.bottom,
      layerThicknessM: run.geometry.thickness,
    },
    events: run.events,
    unresolvedThinLayers: run.config.thinLayers,
    sourceInterpretation: {
      springA:
        "泉 A 与上游承压砂层直接相连（TL-01 亚网格泉脉），停雨后仍保持由上游固定水头支撑的近恒定基流尾迹。",
      springBBeforeCut:
        "开挖前泉 B 仅由本次降雨入渗补给当地表层砂层；流量随表层储水退水而衰减。",
      springBAfterCut:
        "在选柱挖穿夹水层后，承压水经 TL-04 高导贯通带进入表层砂层，泉 B 出现二次、更长的尾迹；泉 A 因分流而略有下降。",
      excavation:
        "开挖事件在同一条时间序列中推进；其层间交换、储水变化和地表/河槽补排均计入同一水量平衡。",
    },
    budgetFinal: run.frames.at(-1)!.state.budget,
    keyProfiles,
    timeSeries: run.frames.map((_, index) => rowFromFrame(run, index)),
  };
}

export function buildBudgetCsv(run: HydroRun): string {
  const rows = run.frames.map((_, index) => rowFromFrame(run, index));
  const headers = Object.keys(rows[0] ?? {});
  const escape = (value: number | string): string => {
    const text = String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header] ?? "")).join(",")),
  ].join("\n");
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function timestampSlug(date = new Date()): string {
  return date.toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

export function downloadHydroJson(run: HydroRun): void {
  const record = buildHydroRecord(run);
  downloadTextFile(
    `hydro-spring-budget-${timestampSlug()}.json`,
    JSON.stringify(record, null, 2),
    "application/json",
  );
}

export function downloadHydroCsv(run: HydroRun): void {
  const csv = `﻿${buildBudgetCsv(run)}`;
  downloadTextFile(`hydro-spring-budget-${timestampSlug()}.csv`, csv, "text/csv");
}
