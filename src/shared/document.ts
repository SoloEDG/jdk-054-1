export type Field = number[];
export type Landscape = {
  size: number;
  bed: Field;
  water: Field;
  sediment: Field;
  plants: Field;
  flow: Field;
  time: number;
  rainIn: number;
  outWater: number;
  outSediment: number;
};
export type Weather = { rain: number; evaporation: number };
export type Experiment = {
  initial: Landscape;
  frames: Landscape[];
  weather: Weather;
  name: string;
};
export type Brush = "raise" | "lower" | "plant" | "clear";
