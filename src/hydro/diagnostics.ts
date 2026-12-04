import {
  LAYER_IDS,
  SPRING_A_INDEX,
  SPRING_B_INDEX,
  type Geometry,
  type HydroRun,
  type HydroState,
  type LayerId,
} from "./types";
import { rateToLph } from "./model";

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function layerSaturation(
  state: HydroState,
  geometry: Geometry,
  layer: LayerId,
  index: number,
): number {
  const layerIndex = LAYER_IDS.indexOf(layer);
  const head = state.head[layerIndex][index];
  const bottom = geometry.bottom[layer];
  const thickness = geometry.thickness[layer][index];
  return clamp((head - bottom) / thickness, 0, 1);
}

export function upperWaterTable(state: HydroState, geometry: Geometry, index: number): number {
  return clamp(state.head[0][index], geometry.bottom.upper, geometry.surface[index]);
}

export interface LayerDiagnostic {
  id: LayerId;
  name: string;
  head: number;
  bottom: number;
  top: number;
  thickness: number;
  saturation: number;
  porosity: number;
  kh: number;
  kv: number;
  verticalDownRate: number; // m3/day across interface immediately below this layer
  verticalDirection: "down" | "up" | "balanced";
}

export interface ColumnDiagnostic {
  index: number;
  x: number;
  surface: number;
  pondDepth: number;
  surfaceHead: number;
  cut: boolean;
  surfaceExchangeRate: number; // positive down
  cutRate: number; // positive down U-C
  layers: LayerDiagnostic[];
}

export function diagnoseColumn(
  state: HydroState,
  geometry: Geometry,
  cfg: HydroRun["config"],
  index: number,
): ColumnDiagnostic {
  const topByLayer: Record<LayerId, number> = {
    upper: geometry.surface[index],
    aquitard: geometry.bottom.upper,
    confined: geometry.bottom.aquitard,
  };
  const verticalBelow: Record<LayerId, number> = {
    upper: state.last.v01Rate[index] ?? 0,
    aquitard: state.last.v12Rate[index] ?? 0,
    confined: 0,
  };
  const layers: LayerDiagnostic[] = LAYER_IDS.map((id) => {
    const rate = verticalBelow[id];
    const verticalDirection: LayerDiagnostic["verticalDirection"] =
      Math.abs(rate) < 0.002 ? "balanced" : rate > 0 ? "down" : "up";
    return {
      id,
      name: cfg.layers[id].name,
      head: state.head[LAYER_IDS.indexOf(id)][index],
      bottom: geometry.bottom[id],
      top: topByLayer[id],
      thickness: geometry.thickness[id][index],
      saturation: layerSaturation(state, geometry, id, index),
      porosity: cfg.layers[id].porosity,
      kh: cfg.layers[id].kh,
      kv: cfg.layers[id].kv,
      verticalDownRate: rate,
      verticalDirection,
    };
  });
  return {
    index,
    x: geometry.x[index],
    surface: geometry.surface[index],
    pondDepth: state.pond[index],
    surfaceHead: geometry.surface[index] + state.pond[index],
    cut: state.cuts[index],
    surfaceExchangeRate: state.last.surfaceExchangeRate[index] ?? 0,
    cutRate: state.last.cutRate[index] ?? 0,
    layers,
  };
}

export interface RunSummary {
  qAInitialLph: number;
  qBFinalLph: number;
  qAFinalLph: number;
  qBPeakLph: number;
  qAPeakLph: number;
  qBPreCutPeakLph: number;
  qBPostCutPeakLph: number;
  qBPreCutPeakHour: number;
  qBPostCutPeakHour: number;
  qBBeforeCutLph: number;
  qBAfterCutLph: number;
  cutUpwardM3: number;
  closureResidualMax: number;
  rainM3: number;
  upstreamM3: number;
  springAM3: number;
  springBM3: number;
  surfaceOutM3: number;
  storageChangeM3: number;
  infiltrationGrossM3: number;
  gwToRiverGrossM3: number;
}

export function summarizeRun(run: HydroRun): RunSummary {
  const states = run.frames.map((frame) => frame.state);
  const times = run.frames.map((frame) => frame.t);
  const final = states.at(-1)!;
  const cutTime = run.config.cutEnabled ? run.config.cutHour : Number.POSITIVE_INFINITY;
  const beforeIndex = Math.max(0, Math.round((cutTime - 0.5) / 0.5));
  const afterIndex = Math.min(run.frames.length - 1, Math.round((cutTime + 6) / 0.5));
  const bRates = states.map((s) => rateToLph(s.last.springBRate));
  const aRates = states.map((s) => rateToLph(s.last.springARate));
  const residualMax = Math.max(...states.map((s) => Math.abs(s.budget.residual)));
  const preCutB = bRates.map((value, i) => ({ value, time: times[i] })).filter((point) => point.time <= cutTime + 1e-9);
  const postCutB = bRates.map((value, i) => ({ value, time: times[i] })).filter((point) => point.time > cutTime + 1e-9);
  const preCutPeak = preCutB.reduce((best, point) => (point.value > best.value ? point : best), { value: 0, time: 0 });
  const postCutPeak = postCutB.reduce((best, point) => (point.value > best.value ? point : best), { value: 0, time: 0 });
  return {
    qAInitialLph: aRates[0] ?? 0,
    qAFinalLph: aRates.at(-1) ?? 0,
    qBFinalLph: bRates.at(-1) ?? 0,
    qBPeakLph: Math.max(...bRates),
    qAPeakLph: Math.max(...aRates),
    qBPreCutPeakLph: preCutPeak.value,
    qBPostCutPeakLph: postCutPeak.value,
    qBPreCutPeakHour: preCutPeak.time,
    qBPostCutPeakHour: postCutPeak.time,
    qBBeforeCutLph: bRates[beforeIndex] ?? 0,
    qBAfterCutLph: bRates[afterIndex] ?? 0,
    cutUpwardM3: final.budget.cutUpward,
    closureResidualMax: residualMax,
    rainM3: final.budget.rain,
    upstreamM3: final.budget.upstreamInflow,
    springAM3: final.budget.springA,
    springBM3: final.budget.springB,
    surfaceOutM3: final.budget.surfaceOutflow,
    storageChangeM3: final.budget.storageChange,
    infiltrationGrossM3: final.budget.infiltrationGross,
    gwToRiverGrossM3: final.budget.gwToRiverGross,
  };
}

export function sourceExplanation(run: HydroRun, cursor: number): {
  title: string;
  body: string;
  tag: "pre-cut" | "post-cut" | "no-cut";
} {
  const frame = run.frames[Math.min(cursor, run.frames.length - 1)];
  const state = frame.state;
  const cutEvent = run.events.find((event) => event.type === "cut");
  const cutIndex = cutEvent?.index ?? run.config.cutIndex;
  const isAfterCut = state.cuts[cutIndex] === true || !run.config.cutEnabled;
  if (!run.config.cutEnabled || !cutEvent) {
    return {
      tag: "no-cut",
      title: "未开挖：旧泉流来源对照",
      body: `当前 t=${frame.t.toFixed(1)} h。泉 A（x=${(SPRING_A_INDEX * 0.25 + 0.125).toFixed(2)} m，z=5.40 m）始终由左侧固定高水头的上游承压砂层经 TL-01 天然泉脉供给；泉 B（x=${(SPRING_B_INDEX * 0.25 + 0.125).toFixed(2)} m）只接收降雨入渗，停雨后呈快速衰减尾迹。`,
    };
  }
  if (!isAfterCut) {
    return {
      tag: "pre-cut",
      title: `开挖前 t=${frame.t.toFixed(1)} h：旧泉流仍可溯源`,
      body: `该帧位于 ${cutEvent.timeHours.toFixed(1)} h 开挖之前。泉 A 流量 ${rateToLph(state.last.springARate).toFixed(2)} L/h 来自上游承压边界累计补给 ${state.budget.upstreamInflow.toFixed(2)} m³ 中的承压水；泉 B 流量 ${rateToLph(state.last.springBRate).toFixed(2)} L/h 来自本次降雨入渗形成的当地上层砂储水。时间轴拖回开挖标记左侧即可复核。`,
    };
  }
  return {
    tag: "post-cut",
    title: `开挖后 t=${frame.t.toFixed(1)} h：路径被重新接通`,
    body: `x=${((cutIndex + 0.5) * 0.25).toFixed(2)} m 的夹层已贯通，累计由承压层向上越流 ${state.budget.cutUpward.toFixed(2)} m³。泉 A 仍以上游承压水为主，但部分压力/水量被新窗口分流；泉 B 在雨水尾迹之外获得深层补给，尾迹由快速消退转为较长的二次尾迹。`,
  };
}
