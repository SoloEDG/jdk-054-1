import {
  DX,
  FRAME_HOURS,
  LAYER_IDS,
  NX,
  PROFILE_WIDTH,
  RIVER_START,
  SPRING_A_INDEX,
  SPRING_B_INDEX,
  SPRING_ELEV,
  SUBSTEP_HOURS,
  WEIR_ELEV,
  type BudgetTotals,
  type FluxSnapshot,
  type HydroConfig,
  type HydroEvent,
  type HydroFrame,
  type HydroRun,
  type HydroState,
  type LayerId,
  type Geometry,
} from "./types";
import { createGeometry } from "./model";

interface Accumulator {
  rain: number;
  infiltration: number;
  infiltrationGross: number;
  groundToSurface: number;
  gwToRiver: number;
  gwToRiverGross: number;
  riverRechargeGross: number;
  surfaceOutflow: number;
  springA: number;
  springB: number;
  upstream: number;
  v01: number[];
  v12: number[];
  cut: number[];
  surfaceExchange: number[];
  h: number[][];
  surfaceEdge: number[];
  cutUpward: number;
}

function createAccumulator(): Accumulator {
  return {
    rain: 0,
    infiltration: 0,
    infiltrationGross: 0,
    groundToSurface: 0,
    gwToRiver: 0,
    gwToRiverGross: 0,
    riverRechargeGross: 0,
    surfaceOutflow: 0,
    springA: 0,
    springB: 0,
    upstream: 0,
    v01: Array.from({ length: NX }, () => 0),
    v12: Array.from({ length: NX }, () => 0),
    cut: Array.from({ length: NX }, () => 0),
    surfaceExchange: Array.from({ length: NX }, () => 0),
    h: LAYER_IDS.map(() => Array.from({ length: NX - 1 }, () => 0)),
    surfaceEdge: Array.from({ length: NX - 1 }, () => 0),
    cutUpward: 0,
  };
}

export function emptyBudget(): BudgetTotals {
  return {
    rain: 0,
    upstreamInflow: 0,
    springA: 0,
    springB: 0,
    surfaceOutflow: 0,
    infiltration: 0,
    infiltrationGross: 0,
    groundToSurface: 0,
    gwToRiver: 0,
    gwToRiverGross: 0,
    riverRechargeGross: 0,
    v01Down: 0,
    v12Down: 0,
    cutUpward: 0,
    storageChange: 0,
    storageReclassification: 0,
    residual: 0,
  };
}

export function emptyFlux(dtHours = FRAME_HOURS): FluxSnapshot {
  return {
    dtHours,
    rainRateMPerDay: 0,
    rainVolume: 0,
    infiltrationVolume: 0,
    gwToRiverVolume: 0,
    surfaceOutflowVolume: 0,
    springAVolume: 0,
    springBVolume: 0,
    upstreamVolume: 0,
    v01Rate: Array.from({ length: NX }, () => 0),
    v12Rate: Array.from({ length: NX }, () => 0),
    cutRate: Array.from({ length: NX }, () => 0),
    surfaceExchangeRate: Array.from({ length: NX }, () => 0),
    hRate: LAYER_IDS.map(() => Array.from({ length: NX - 1 }, () => 0)),
    surfaceEdgeRate: Array.from({ length: NX - 1 }, () => 0),
    springARate: 0,
    springBRate: 0,
    infiltrationRate: 0,
    gwToRiverRate: 0,
    surfaceOutflowRate: 0,
    upstreamRate: 0,
  };
}

function cutActive(state: HydroState, index: number): boolean {
  return state.cuts[index] === true;
}

function layerKv(cfg: HydroConfig, state: HydroState, layer: LayerId, index: number): number {
  if (layer === "aquitard" && cutActive(state, index)) return cfg.cutKv;
  return cfg.layers[layer].kv;
}

function layerKh(cfg: HydroConfig, state: HydroState, layer: LayerId, index: number): number {
  if (layer === "aquitard" && cutActive(state, index)) return cfg.cutKh;
  return cfg.layers[layer].kh;
}

function layerStorage(cfg: HydroConfig, state: HydroState, layer: LayerId, index: number): number {
  if (layer === "aquitard" && cutActive(state, index)) return cfg.cutStorage;
  return cfg.layers[layer].storage;
}

export function storageVolume(state: HydroState, geometry: Geometry, cfg: HydroConfig): number {
  let volume = state.pond.reduce((sum, depth) => sum + depth * geometry.area, 0);
  for (const layer of LAYER_IDS) {
    const bottom = geometry.bottom[layer];
    for (let i = 0; i < NX; i += 1) {
      const storageCoefficient = layerStorage(cfg, state, layer, i);
      volume += geometry.area * storageCoefficient * (state.head[LAYER_IDS.indexOf(layer)][i] - bottom);
    }
  }
  return volume;
}

function limitVolume(requested: number, available: number): number {
  const magnitude = Math.abs(requested);
  if (magnitude <= available || available <= 0) {
    return available <= 0 ? 0 : requested;
  }
  return Math.sign(requested) * available;
}

function integrate(
  state: HydroState,
  cfg: HydroConfig,
  dtHours: number,
  rainRateMPerDay: number,
  acc: Accumulator | null,
  geometry: Geometry,
): void {
  const substepCount = Math.max(1, Math.ceil(dtHours / SUBSTEP_HOURS));
  const subHours = dtHours / substepCount;
  const dtDays = subHours / 24;
  const area = geometry.area;

  for (let step = 0; step < substepCount; step += 1) {
    // 1. Rain falls on the surface and becomes ponded water.
    if (rainRateMPerDay > 0) {
      for (let i = 0; i < NX; i += 1) {
        state.pond[i] += rainRateMPerDay * dtDays;
        if (acc) acc.rain += rainRateMPerDay * dtDays * area;
      }
    }

    // 2. Shallow overland routing between adjacent surface columns.
    for (let i = 0; i < NX - 1; i += 1) {
      const headI = geometry.surface[i] + state.pond[i];
      const headJ = geometry.surface[i + 1] + state.pond[i + 1];
      const flowDepth = Math.max(0.002, (state.pond[i] + state.pond[i + 1]) * 0.5);
      const transmissivity = 8 * flowDepth; // effective sheet-flow transmissivity, m^2/day
      const conductance = (PROFILE_WIDTH * transmissivity) / DX;
      let volume = conductance * (headI - headJ) * dtDays;
      const donor = volume >= 0 ? i : i + 1;
      volume = limitVolume(volume, state.pond[donor] * area);
      if (volume !== 0) {
        state.pond[i] -= volume / area;
        state.pond[i + 1] += volume / area;
        if (acc) acc.surfaceEdge[i] += volume;
      }
    }

    // 3. River/outlet weir at the downstream end of the channel.
    {
      const i = NX - 1;
      const surfaceHead = geometry.surface[i] + state.pond[i];
      const discharge = cfg.weirCoefficient * Math.max(surfaceHead - WEIR_ELEV, 0);
      let volume = discharge * dtDays;
      volume = limitVolume(volume, state.pond[i] * area);
      if (volume > 0) {
        state.pond[i] -= volume / area;
        if (acc) acc.surfaceOutflow += volume;
      }
    }

    // 4. Surface pond <-> upper sand: infiltration and groundwater return to the channel/surface.
    for (let i = 0; i < NX; i += 1) {
      const isChannel = i >= RIVER_START;
      const surfaceK = isChannel ? 0.25 : cfg.layers.upper.kv;
      const surfaceResistanceLength = isChannel ? 0.25 : 0.22;
      const conductance = (surfaceK * area) / surfaceResistanceLength;
      const surfaceHead = geometry.surface[i] + state.pond[i];
      const upperHead = state.head[0][i];
      const signedVolume = conductance * (surfaceHead - upperHead) * dtDays;

      let volume = signedVolume;
      if (volume >= 0) {
        volume = limitVolume(volume, state.pond[i] * area);
      } else {
        const available =
          area * layerStorage(cfg, state, "upper", i) * Math.max(upperHead - geometry.bottom.upper, 0);
        volume = limitVolume(volume, available);
      }
        if (volume !== 0) {
          state.pond[i] -= volume / area;
          state.head[0][i] += volume / (area * layerStorage(cfg, state, "upper", i));
          if (acc) {
            acc.surfaceExchange[i] += volume;
            acc.infiltration += volume; // signed net positive: surface -> upper
            if (volume > 0) {
              acc.infiltrationGross += volume;
              if (isChannel) acc.riverRechargeGross += volume;
            } else {
              acc.groundToSurface += -volume;
              if (isChannel) acc.gwToRiverGross += -volume;
            }
            if (isChannel) acc.gwToRiver -= volume; // signed net positive means upper -> river
          }
        }
    }

    // 5. Vertical exchange across the upper/aquitard and aquitard/confined interfaces.
    const verticalInterfaces: Array<{ upper: LayerId; lower: LayerId; accumulator: number[] }> = [
      { upper: "upper", lower: "aquitard", accumulator: acc ? acc.v01 : [] },
      { upper: "aquitard", lower: "confined", accumulator: acc ? acc.v12 : [] },
    ];
    for (const interfaceDef of verticalInterfaces) {
      const upperIndex = LAYER_IDS.indexOf(interfaceDef.upper);
      const lowerIndex = LAYER_IDS.indexOf(interfaceDef.lower);
      for (let i = 0; i < NX; i += 1) {
        // Excavated columns use the direct upper-confined breach below instead of the intact interlayer resistance.
        if (cutActive(state, i)) continue;
        const upperThickness = geometry.thickness[interfaceDef.upper][i];
        const lowerThickness = geometry.thickness[interfaceDef.lower][i];
        const resistance =
          upperThickness / (2 * layerKv(cfg, state, interfaceDef.upper, i)) +
          lowerThickness / (2 * layerKv(cfg, state, interfaceDef.lower, i));
        const conductance = area / resistance;
        // Positive volume is downward, from the upper layer to the lower layer.
        let volume =
          conductance * (state.head[upperIndex][i] - state.head[lowerIndex][i]) * dtDays;
        const donorLayer = volume >= 0 ? interfaceDef.upper : interfaceDef.lower;
        const donorHead = state.head[LAYER_IDS.indexOf(donorLayer)][i];
        const available =
          area *
          layerStorage(cfg, state, donorLayer, i) *
          Math.max(donorHead - geometry.bottom[donorLayer], 0);
        volume = limitVolume(volume, available);
        if (volume !== 0) {
          state.head[upperIndex][i] -= volume / (area * layerStorage(cfg, state, interfaceDef.upper, i));
          state.head[lowerIndex][i] += volume / (area * layerStorage(cfg, state, interfaceDef.lower, i));
          if (acc) {
            interfaceDef.accumulator[i] += volume;
            if (cutActive(state, i) && interfaceDef.lower === "confined" && volume < 0) {
              acc.cutUpward += -volume;
            }
          }
        }
      }
    }

    // 5b. Excavation breach: direct high-conductance connection across the pierced interlayer.
    for (let i = 0; i < NX; i += 1) {
      if (!cutActive(state, i)) continue;
      const upperIndex = LAYER_IDS.indexOf("upper");
      const confinedIndex = LAYER_IDS.indexOf("confined");
      // Positive volume is downward: upper sand -> confined sand.
      let volume = cfg.cutConductance * (state.head[upperIndex][i] - state.head[confinedIndex][i]) * dtDays;
      const donorLayer: LayerId = volume >= 0 ? "upper" : "confined";
      const donorIndex = LAYER_IDS.indexOf(donorLayer);
      const available =
        area *
        layerStorage(cfg, state, donorLayer, i) *
        Math.max(state.head[donorIndex][i] - geometry.bottom[donorLayer], 0);
      volume = limitVolume(volume, available);
      if (volume !== 0) {
        state.head[upperIndex][i] -= volume / (area * layerStorage(cfg, state, "upper", i));
        state.head[confinedIndex][i] += volume / (area * layerStorage(cfg, state, "confined", i));
        if (acc) {
          acc.cut[i] += volume;
          if (volume < 0) acc.cutUpward += -volume;
        }
      }
    }

    // 6. Horizontal Darcy flow inside each layer.
    for (const layer of LAYER_IDS) {
      const layerIndex = LAYER_IDS.indexOf(layer);
      const bottom = geometry.bottom[layer];
      for (let i = 0; i < NX - 1; i += 1) {
        const transmissivityAt = (column: number): number => {
          const k = layerKh(cfg, state, layer, column);
          if (layer === "upper") {
            const saturatedThickness = Math.max(
              0,
              Math.min(geometry.thickness.upper[column], state.head[layerIndex][column] - bottom),
            );
            return k * saturatedThickness;
          }
          return k * geometry.thickness[layer][column];
        };
        const transmissivity = (transmissivityAt(i) + transmissivityAt(i + 1)) * 0.5;
        const conductance = (PROFILE_WIDTH * transmissivity) / DX;
        let volume =
          conductance * (state.head[layerIndex][i] - state.head[layerIndex][i + 1]) * dtDays;
        const donor = volume >= 0 ? i : i + 1;
        const available =
          area *
          layerStorage(cfg, state, layer, donor) *
          Math.max(state.head[layerIndex][donor] - bottom, 0);
        volume = limitVolume(volume, available);
        if (volume !== 0) {
          state.head[layerIndex][i] -= volume / (area * layerStorage(cfg, state, layer, i));
          state.head[layerIndex][i + 1] += volume / (area * layerStorage(cfg, state, layer, i + 1));
          if (acc) acc.h[layerIndex][i] += volume;
        }
      }
    }

    // 7. Two equal-elevation spring mouths as conductance boundary sinks.
    const springTransfer = (
      layer: LayerId,
      column: number,
      accumulatorKey: "springA" | "springB",
    ): void => {
      const layerIndex = LAYER_IDS.indexOf(layer);
      const discharge = cfg.springConductance * Math.max(state.head[layerIndex][column] - SPRING_ELEV, 0);
      let volume = discharge * dtDays;
      const available =
        area *
        layerStorage(cfg, state, layer, column) *
        Math.max(state.head[layerIndex][column] - geometry.bottom[layer], 0);
      volume = limitVolume(volume, available);
      if (volume > 0) {
        state.head[layerIndex][column] -= volume / (area * layerStorage(cfg, state, layer, column));
        if (acc) acc[accumulatorKey] += volume;
      }
    };
    springTransfer("confined", SPRING_A_INDEX, "springA");
    springTransfer("upper", SPRING_B_INDEX, "springB");

    // 8. Fixed-head upstream boundary for the confined sand at x=0.
    {
      const layer: LayerId = "confined";
      const i = 0;
      const layerIndex = LAYER_IDS.indexOf(layer);
      const coefficient = layerStorage(cfg, state, layer, i);
      const volume = area * coefficient * (cfg.upstreamHead - state.head[layerIndex][i]);
      state.head[layerIndex][i] = cfg.upstreamHead;
      if (acc) acc.upstream += volume;
    }
  }
}

function ratesFromAccumulator(acc: Accumulator, dtHours: number, rainRate: number): FluxSnapshot {
  const dtDays = dtHours / 24;
  const rate = (volume: number): number => volume / dtDays;
  const v01Rate = acc.v01.map(rate);
  const v12Rate = acc.v12.map(rate);
  const cutRate = acc.cut.map(rate);
  const surfaceExchangeRate = acc.surfaceExchange.map(rate);
  const hRate = acc.h.map((edges) => edges.map(rate));
  const surfaceEdgeRate = acc.surfaceEdge.map(rate);
  return {
    dtHours,
    rainRateMPerDay: rainRate,
    rainVolume: acc.rain,
    infiltrationVolume: acc.infiltration,
    gwToRiverVolume: acc.gwToRiver,
    surfaceOutflowVolume: acc.surfaceOutflow,
    springAVolume: acc.springA,
    springBVolume: acc.springB,
    upstreamVolume: acc.upstream,
    v01Rate,
    v12Rate,
    cutRate,
    surfaceExchangeRate,
    hRate,
    surfaceEdgeRate,
    springARate: rate(acc.springA),
    springBRate: rate(acc.springB),
    infiltrationRate: rate(acc.infiltration),
    gwToRiverRate: rate(acc.gwToRiver),
    surfaceOutflowRate: rate(acc.surfaceOutflow),
    upstreamRate: rate(acc.upstream),
  };
}

export function measureLast(state: HydroState, cfg: HydroConfig, geometry: Geometry): FluxSnapshot {
  const probe = structuredClone(state);
  const acc = createAccumulator();
  integrate(probe, cfg, FRAME_HOURS, 0, acc, geometry);
  return ratesFromAccumulator(acc, FRAME_HOURS, 0);
}

export function createInitialState(cfg: HydroConfig, spinUpDays = 8): HydroState {
  const geometry = createGeometry();
  const head: number[][] = [
    // Upper sand: a low pre-rain water table, below both spring thresholds at the benches.
    geometry.x.map((x, i) =>
      Math.min(geometry.surface[i] - 0.22, 5.18 + 0.004 * (NX - 1 - i) + 0.003 * x),
    ),
    // Aquitard: high but nearly isolated piezometric head.
    geometry.x.map((x) => 5.72 - 0.012 * x),
    // Confined sand: strong upstream head, enough for spring A at z=5.40 m.
    geometry.x.map((x, i) => (i === 0 ? cfg.upstreamHead : 6.42 - 0.018 * x)),
  ];

  const initialEvent: HydroEvent = {
    timeHours: 0,
    type: "init",
    message: "准稳定初始态：泉 A 由上游承压砂层经天然泉脉维持；泉 B 位于当地砂层水位以下阈值，近干涸。",
  };

  const state: HydroState = {
    timeHours: 0,
    frame: 0,
    head,
    pond: Array.from({ length: NX }, () => 0),
    cuts: Array.from({ length: NX }, () => false),
    events: [initialEvent],
    budget: emptyBudget(),
    last: emptyFlux(),
    initialStorage: 0,
  };

  // Spin up the pre-rain baseflow state without counting spin-up water in the experiment budget.
  integrate(state, cfg, spinUpDays * 24, 0, null, geometry);
  state.initialStorage = storageVolume(state, geometry, cfg);
  state.last = measureLast(state, cfg, geometry);
  return state;
}

export function applyCut(
  state: HydroState,
  cfg: HydroConfig,
  index: number,
  geometry: Geometry = createGeometry(),
): HydroEvent {
  state.cuts[index] = true;
  // Switching the represented storage coefficient is a model reclassification, not water input.
  const oldStorageCoefficient = cfg.layers.aquitard.storage;
  const newStorageCoefficient = cfg.cutStorage;
  const storageJump =
    geometry.area *
    (newStorageCoefficient - oldStorageCoefficient) *
    (state.head[LAYER_IDS.indexOf("aquitard")][index] - geometry.bottom.aquitard);
  state.budget.storageReclassification += storageJump;

  const event: HydroEvent = {
    timeHours: state.timeHours,
    type: "cut",
    index,
    message: `在 x=${((index + 0.5) * DX).toFixed(2)} m 挖穿弱透水夹水层，原夹层柱改为高导贯通带。`,
  };
  state.events.push(event);
  return event;
}

export function advanceFrame(state: HydroState, cfg: HydroConfig, geometry: Geometry = createGeometry()): HydroState {
  const rainRate =
    state.timeHours < cfg.rainHours - 1e-9 ? (cfg.rainMmPerHour / 1000) * 24 : 0;
  const accumulator = createAccumulator();
  integrate(state, cfg, FRAME_HOURS, rainRate, accumulator, geometry);

  state.timeHours = Math.round((state.timeHours + FRAME_HOURS) * 1000) / 1000;
  state.frame += 1;

  const budget = state.budget;
  budget.rain += accumulator.rain;
  budget.upstreamInflow += accumulator.upstream;
  budget.springA += accumulator.springA;
  budget.springB += accumulator.springB;
  budget.surfaceOutflow += accumulator.surfaceOutflow;
  budget.infiltration += accumulator.infiltration;
  budget.infiltrationGross += accumulator.infiltrationGross;
  budget.groundToSurface += accumulator.groundToSurface;
  budget.gwToRiver += accumulator.gwToRiver;
  budget.gwToRiverGross += accumulator.gwToRiverGross;
  budget.riverRechargeGross += accumulator.riverRechargeGross;
  budget.v01Down += accumulator.v01.reduce((sum, value) => sum + value, 0);
  budget.v12Down += accumulator.v12.reduce((sum, value) => sum + value, 0);
  budget.cutUpward += accumulator.cutUpward;
  const rawStorageChange = storageVolume(state, geometry, cfg) - state.initialStorage;
  budget.storageChange = rawStorageChange - budget.storageReclassification;
  budget.residual =
    budget.storageChange -
    (budget.rain +
      budget.upstreamInflow -
      budget.springA -
      budget.springB -
      budget.surfaceOutflow);

  state.last = ratesFromAccumulator(
    accumulator,
    FRAME_HOURS,
    rainRate,
  );
  return state;
}

export function buildRun(cfg: HydroConfig): HydroRun {
  const geometry = createGeometry();
  const state = createInitialState(cfg);
  const frames: HydroFrame[] = [{ t: 0, state: structuredClone(state) }];
  let cutFrameIndex: number | undefined;
  const frameCount = Math.round(cfg.totalHours / FRAME_HOURS);

  for (let frame = 1; frame <= frameCount; frame += 1) {
    if (cfg.cutEnabled && !state.cuts[cfg.cutIndex] && state.timeHours >= cfg.cutHour - 1e-9) {
      applyCut(state, cfg, cfg.cutIndex, geometry);
    }
    advanceFrame(state, cfg, geometry);
    frames.push({ t: state.timeHours, state: structuredClone(state) });
    if (cutFrameIndex === undefined && state.events.some((event) => event.type === "cut")) {
      cutFrameIndex = frames.length - 1;
    }
  }

  return {
    config: cfg,
    geometry,
    frames,
    events: structuredClone(state.events),
    cutFrameIndex,
  };
}

export function nearestFrameIndex(frames: HydroFrame[], timeHours: number): number {
  let best = 0;
  let bestDistance = Infinity;
  frames.forEach((frame, index) => {
    const distance = Math.abs(frame.t - timeHours);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  });
  return best;
}
