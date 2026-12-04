import type { Landscape, Weather } from "../../../shared/document";
export function addRain(state: Landscape, weather: Weather, dt: number): Landscape {
  const added = weather.rain * dt;
  return {
    ...state,
    water: state.water.map((value) => Math.max(0, value + added - weather.evaporation * dt)),
    rainIn: state.rainIn + added * state.water.length,
  };
}
