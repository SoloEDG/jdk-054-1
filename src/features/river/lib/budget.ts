import type { Landscape } from "../../../shared/document";
import { total } from "../../../shared/grid";
export function landscapeBudget(state: Landscape, initial: Landscape) {
  return {
    water: total(state.water),
    sediment: total(state.sediment),
    erosion: total(initial.bed) - total(state.bed),
    solidError:
      total(state.bed) +
      total(state.sediment) +
      state.outSediment -
      total(initial.bed) -
      total(initial.sediment),
  };
}
