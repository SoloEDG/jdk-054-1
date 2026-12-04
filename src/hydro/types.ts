export const NX = 48;
export const DX = 0.25; // m per profile column
export const PROFILE_WIDTH = 1; // m, unit-width section along the contour
export const DOMAIN_LENGTH = NX * DX;

export const SPRING_ELEV = 5.4; // m, both spring mouths are at this elevation
export const SPRING_A_INDEX = 28; // x = 7.125 m, connected to upstream confined sand
export const SPRING_B_INDEX = 37; // x = 9.375 m, local rain-fed upper sand
export const RIVER_START = 42;
export const RIVER_END = 47;

export const Z_BASE_TOP = 1.15; // top of impermeable base
export const Z_CONFINED_TOP = 3.35; // top of confined sand / bottom of aquitard
export const Z_AQUITARD_TOP = 4.25; // top of weak interlayer / bottom of upper sand
export const RIVER_BED = 4.55;
export const WEIR_ELEV = 4.86;
export const UPSTREAM_HEAD = 6.35;

export const FRAME_HOURS = 0.5;
export const SUBSTEP_HOURS = 0.006;

export type LayerId = "upper" | "aquitard" | "confined";
export const LAYER_IDS: LayerId[] = ["upper", "aquitard", "confined"];

export interface LayerParameter {
  id: LayerId;
  name: string;
  role: string;
  porosity: number; // pore volume / bulk volume
  storage: number; // effective head storage coefficient used by the finite-volume update
  kh: number; // horizontal hydraulic conductivity, m/day
  kv: number; // vertical hydraulic conductivity, m/day
  color: string;
  softColor: string;
}

export interface ThinLayerRecord {
  id: string;
  name: string;
  location: string;
  thicknessM: number;
  resolution: "subgrid_conductance" | "layer_node" | "boundary_conduit";
  effectiveKh?: number;
  effectiveKv?: number;
  conductanceM2PerDay?: number;
  note: string;
}

export interface HydroConfig {
  rainMmPerHour: number;
  rainHours: number;
  totalHours: number;
  cutEnabled: boolean;
  cutHour: number;
  cutIndex: number;
  cutKh: number;
  cutKv: number;
  cutPorosity: number;
  cutStorage: number;
  cutConductance: number; // direct upper-confined breach conductance, m^2/day
  springConductance: number;
  weirCoefficient: number;
  upstreamHead: number;
  layers: Record<LayerId, LayerParameter>;
  thinLayers: ThinLayerRecord[];
}

export interface Geometry {
  x: number[];
  edgeX: number[];
  surface: number[]; // ground / channel-bed elevation at cell centre
  bottom: Record<LayerId, number>;
  thickness: Record<LayerId, number[]>;
  area: number; // DX * width, m^2 plan area of one column
}

export interface HydroEvent {
  timeHours: number;
  type: "init" | "rain-start" | "rain-stop" | "cut";
  index?: number;
  message: string;
}

export interface BudgetTotals {
  rain: number;
  upstreamInflow: number; // signed cumulative volume; positive into the section
  springA: number;
  springB: number;
  surfaceOutflow: number;
  infiltration: number; // signed net surface -> upper layer
  infiltrationGross: number; // gross surface -> upper during infiltration
  groundToSurface: number; // gross upper -> surface pond / seepage
  gwToRiver: number; // signed net upper layer -> channel surface
  gwToRiverGross: number; // gross upper -> river channel
  riverRechargeGross: number; // gross river channel -> upper layer
  v01Down: number; // signed net upper -> aquitard
  v12Down: number; // signed net aquitard -> confined
  cutUpward: number; // signed net volume rising through the excavated column
  storageChange: number;
  storageReclassification: number; // storage-coefficient jump caused by replacing the cut layer
  residual: number;
}

export interface FluxSnapshot {
  dtHours: number;
  rainRateMPerDay: number;
  rainVolume: number;
  infiltrationVolume: number;
  gwToRiverVolume: number;
  surfaceOutflowVolume: number;
  springAVolume: number;
  springBVolume: number;
  upstreamVolume: number;
  // Average rate over the frame, m^3/day. Vertical arrays are positive downward.
  v01Rate: number[];
  v12Rate: number[];
  cutRate: number[]; // average direct cut exchange per excavated column, positive downward
  surfaceExchangeRate: number[]; // surface pond/channel -> upper sand, positive downward
  hRate: number[][]; // [layer][edge], positive toward increasing x
  surfaceEdgeRate: number[]; // positive toward increasing x
  springARate: number;
  springBRate: number;
  infiltrationRate: number;
  gwToRiverRate: number;
  surfaceOutflowRate: number;
  upstreamRate: number;
}

export interface HydroState {
  timeHours: number;
  frame: number;
  head: number[][]; // [layer][column], m hydraulic head
  pond: number[]; // surface-water depth, m
  cuts: boolean[];
  events: HydroEvent[];
  budget: BudgetTotals;
  last: FluxSnapshot;
  initialStorage: number;
}

export interface HydroFrame {
  t: number;
  state: HydroState;
}

export interface HydroRun {
  config: HydroConfig;
  geometry: Geometry;
  frames: HydroFrame[];
  events: HydroEvent[];
  cutFrameIndex?: number;
}
