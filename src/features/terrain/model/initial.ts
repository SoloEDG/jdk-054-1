import type { Landscape } from "../../../shared/document";
export function initialLandscape(size = 64): Landscape {
  const bed = Array.from({ length: size * size }, (_, index) => {
    const x = (index % size) / size;
    const y = Math.floor(index / size) / size;
    const ridge = 3.7 * Math.exp(-Math.pow((x - 0.27 - 0.1 * Math.sin(y * 8)) / 0.18, 2));
    const hill = 2.6 * Math.exp(-((x - 0.71) ** 2 + (y - 0.31) ** 2) / 0.042);
    return 0.18 + (1 - y) * 3.2 + ridge + hill + 0.09 * Math.sin(x * 67 + y * 31);
  });
  const zero = () => Array(size * size).fill(0) as number[];
  return {
    size,
    bed,
    water: zero(),
    sediment: zero(),
    plants: zero(),
    flow: zero(),
    time: 0,
    rainIn: 0,
    outWater: 0,
    outSediment: 0,
  };
}
