import type { Landscape } from "../../../shared/document";
export function vegetationResistance(state: Landscape) {
  return state.plants.map((cover) => 1 - cover * 0.87);
}
