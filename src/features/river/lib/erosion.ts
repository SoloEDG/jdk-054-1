import type { Landscape } from "../../../shared/document";
export function erode(state: Landscape, resistance: number[], dt: number): Landscape {
  const bed = [...state.bed];
  const sediment = [...state.sediment];
  for (let index = 0; index < bed.length; index++) {
    const capacity = state.flow[index] * 0.8;
    const difference = capacity - sediment[index];
    if (difference > 0) {
      const amount = Math.min(bed[index], difference * dt * 0.24 * resistance[index]);
      bed[index] -= amount;
      sediment[index] += amount;
    } else {
      const amount = Math.min(sediment[index], -difference * dt * 0.48);
      bed[index] += amount;
      sediment[index] -= amount;
    }
  }
  return { ...state, bed, sediment };
}
