export function rainDescription(value: number) {
  if (value < 0.005) return "停雨";
  if (value < 0.04) return "小雨";
  if (value < 0.09) return "中雨";
  return "强降雨";
}
export function rainfallMillimeters(value: number) {
  return Math.round(value * 300);
}
