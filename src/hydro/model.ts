import {
  DOMAIN_LENGTH,
  DX,
  LAYER_IDS,
  NX,
  PROFILE_WIDTH,
  RIVER_BED,
  RIVER_END,
  RIVER_START,
  SPRING_A_INDEX,
  SPRING_B_INDEX,
  Z_AQUITARD_TOP,
  Z_BASE_TOP,
  Z_CONFINED_TOP,
  type Geometry,
  type HydroConfig,
  type LayerId,
  type LayerParameter,
  type ThinLayerRecord,
} from "./types";

export const DEFAULT_CUT_INDEX = 35; // x = 8.875 m, immediately upslope of spring B

export function surfaceElevation(x: number): number {
  // Piecewise hillslope: upstream mountain -> spring A bench -> spring B bench -> river.
  if (x <= 1.0) return 8.1 - 0.25 * x;
  if (x <= 5.8) return 7.85 - 0.3 * (x - 1.0);
  if (x <= 6.6) return 6.41 - 0.2 * (x - 5.8);
  if (x <= 6.85) return 6.25 - ((6.25 - 5.4) / 0.25) * (x - 6.6);
  if (x <= 7.8) return 5.4; // spring A bench, mouth elevation 5.40 m
  if (x <= 8.6) return 5.4 + 0.18 * (x - 7.8);
  if (x <= 9.65) return 5.4; // spring B bench, same mouth elevation
  if (x <= 10.2) return 5.4 - 0.55 * (x - 9.65);
  if (x <= 10.55) return 5.07 - 0.18 * (x - 10.2);
  return RIVER_BED; // incised river channel through the rest of the section
}

export function xCenter(index: number): number {
  return (index + 0.5) * DX;
}

export function indexFromX(x: number): number {
  return Math.max(0, Math.min(NX - 1, Math.round(x / DX - 0.5)));
}

export function createGeometry(): Geometry {
  const x = Array.from({ length: NX }, (_, i) => xCenter(i));
  const edgeX = Array.from({ length: NX + 1 }, (_, i) => i * DX);
  const surface = x.map(surfaceElevation);
  const bottom: Record<LayerId, number> = {
    upper: Z_AQUITARD_TOP,
    aquitard: Z_CONFINED_TOP,
    confined: Z_BASE_TOP,
  };
  const thickness: Record<LayerId, number[]> = {
    upper: surface.map((z) => Math.max(0.18, z - Z_AQUITARD_TOP)),
    aquitard: Array.from({ length: NX }, () => Z_AQUITARD_TOP - Z_CONFINED_TOP),
    confined: Array.from({ length: NX }, () => Z_CONFINED_TOP - Z_BASE_TOP),
  };
  return {
    x,
    edgeX,
    surface,
    bottom,
    thickness,
    area: DX * PROFILE_WIDTH,
  };
}

export const DEFAULT_LAYERS: Record<LayerId, LayerParameter> = {
  upper: {
    id: "upper",
    name: "表层透水砂层",
    role: "无压 / 当地雨水入渗与泉 B",
    porosity: 0.34,
    storage: 0.14,
    kh: 3.2,
    kv: 1.15,
    color: "#d7b06a",
    softColor: "rgba(215,176,106,0.34)",
  },
  aquitard: {
    id: "aquitard",
    name: "弱透水夹水层",
    role: "连续夹层 / 阻挡层间越流",
    porosity: 0.2,
    storage: 0.07,
    kh: 0.045,
    kv: 0.012,
    color: "#8a6a4d",
    softColor: "rgba(138,106,77,0.42)",
  },
  confined: {
    id: "confined",
    name: "上游承压砂层",
    role: "高水头上游补给 / 泉 A",
    porosity: 0.3,
    storage: 0.2,
    kh: 5.8,
    kv: 1.8,
    color: "#c48a3f",
    softColor: "rgba(196,138,63,0.38)",
  },
};

export const UNRESOLVED_THIN_LAYERS: ThinLayerRecord[] = [
  {
    id: "TL-01",
    name: "泉 A 天然承压泉脉",
    location: `x=${xCenter(SPRING_A_INDEX).toFixed(2)} m，贯穿夹水层至泉口`,
    thicknessM: 0.05,
    resolution: "boundary_conduit",
    effectiveKh: 42,
    effectiveKv: 42,
    conductanceM2PerDay: 0.8,
    note: "厚度小于剖面网格与层节点分辨率，未画成独立网格；以同高程泉口边界导水系数 G=0.80 m²/d 表示，保证泉 A 直接接收承压砂层水头。",
  },
  {
    id: "TL-02",
    name: "夹水层内粉砂—黏土薄纹层",
    location: "x=0–12 m，z=3.35–4.25 m",
    thicknessM: 0.025,
    resolution: "subgrid_conductance",
    effectiveKv: 0.012,
    note: "2–5 cm 薄纹层无法由当前 0.25 m 柱/整层节点逐格解析；其垂向阻力并入夹水层 Kv=0.012 m/d 的越流导度。",
  },
  {
    id: "TL-03",
    name: "河槽底淤积薄砂层",
    location: `x=${xCenter(RIVER_START).toFixed(2)}–${xCenter(RIVER_END).toFixed(2)} m 河槽`,
    thicknessM: 0.12,
    resolution: "subgrid_conductance",
    effectiveKv: 0.25,
    conductanceM2PerDay: 0.25,
    note: "12 cm 河床淤砂以河槽—表层砂层交换导度表示；地下水位高于河槽时为地下水补给河槽，反之为河水补给地下水。",
  },
  {
    id: "TL-04",
    name: "开挖扰动贯通带",
    location: `可选开挖柱，默认 x=${xCenter(DEFAULT_CUT_INDEX).toFixed(2)} m`,
    thicknessM: 0.25,
    resolution: "subgrid_conductance",
    effectiveKh: 18,
    effectiveKv: 18,
    note: "挖穿夹层后形成的松散砂/裂隙带按柱内高导通道处理，导水能力替换原夹水层参数；开挖本身不增加水量，只改变连通性。",
  },
];

export function createConfig(overrides: Partial<HydroConfig> = {}): HydroConfig {
  return {
    rainMmPerHour: 30,
    rainHours: 6,
    totalHours: 72,
    cutEnabled: true,
    cutHour: 18,
    cutIndex: DEFAULT_CUT_INDEX,
    cutKh: 18,
    cutKv: 18,
    cutPorosity: 0.35,
    cutStorage: 0.18,
    cutConductance: 1.4,
    springConductance: 0.8,
    weirCoefficient: 5.5,
    upstreamHead: 6.35,
    layers: structuredClone(DEFAULT_LAYERS) as Record<LayerId, LayerParameter>,
    thinLayers: structuredClone(UNRESOLVED_THIN_LAYERS),
    ...overrides,
  };
}

export function poreCapacityM3(cfg: HydroConfig, geometry: Geometry, layer: LayerId): number {
  return LAYER_IDS.reduce(
    (sum, _id, i) => sum + cfg.layers[layer].porosity * geometry.area * geometry.thickness[layer][i],
    0,
  );
}

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("zh-CN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function rateToLph(rateM3PerDay: number): number {
  return (rateM3PerDay * 1000) / 24;
}

export function domainAreaM2(): number {
  return DOMAIN_LENGTH * PROFILE_WIDTH;
}

export function riverColumns(): number[] {
  return Array.from({ length: RIVER_END - RIVER_START + 1 }, (_, i) => RIVER_START + i);
}

export { SPRING_A_INDEX, SPRING_B_INDEX, RIVER_START, RIVER_END };
