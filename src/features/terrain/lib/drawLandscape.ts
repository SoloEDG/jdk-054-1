import type { Landscape } from "../../../shared/document";
export function drawLandscape(canvas: HTMLCanvasElement, state: Landscape, layer: string) {
  canvas.width = state.size * 8;
  canvas.height = state.size * 8;
  const context = canvas.getContext("2d")!;
  const { size, bed, water, plants, flow } = state;
  for (let index = 0; index < bed.length; index++) {
    const x = index % size;
    const y = Math.floor(index / size);
    const east = bed[y * size + Math.min(size - 1, x + 1)];
    const south = bed[Math.min(size - 1, y + 1) * size + x];
    const shade = Math.max(
      0.55,
      Math.min(1.3, 1 + (bed[index] - east) * 0.9 + (bed[index] - south) * 0.6),
    );
    const height = Math.min(1, bed[index] / 8);
    let color = [151 + height * 63, 156 + height * 45, 119 + height * 49];
    if (plants[index] > 0.03)
      color = color.map(
        (value, channel) =>
          value * (1 - plants[index] * 0.65) + [53, 113, 79][channel] * plants[index] * 0.65,
      );
    const wet =
      layer === "flow" ? Math.min(0.95, flow[index] * 9) : Math.min(0.85, water[index] * 7);
    color = color.map((value, channel) => value * (1 - wet) + [40, 119, 158][channel] * wet);
    context.fillStyle = `rgb(${color.map((value) => Math.round(value * shade)).join(",")})`;
    context.fillRect(x * 8, y * 8, 8, 8);
    if (Math.floor(bed[index] * 5) !== Math.floor(east * 5)) {
      context.fillStyle = "rgba(45,66,48,.18)";
      context.fillRect(x * 8 + 7, y * 8, 1, 8);
    }
  }
}
