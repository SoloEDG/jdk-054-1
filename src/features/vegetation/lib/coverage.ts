export function vegetationCoverage(plants: number[]) {
  return plants.reduce((sum, value) => sum + value, 0) / plants.length;
}
