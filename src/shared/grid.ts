export function neighbours(index: number, size: number) {
  const x = index % size;
  const y = Math.floor(index / size);
  return [
    x > 0 ? index - 1 : -1,
    x < size - 1 ? index + 1 : -1,
    y > 0 ? index - size : -1,
    y < size - 1 ? index + size : -1,
  ].filter((value) => value >= 0);
}
export function total(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0);
}
export function copyLandscape<T>(value: T): T {
  return structuredClone(value);
}
