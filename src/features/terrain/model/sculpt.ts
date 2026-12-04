import type { Brush, Landscape } from "../../../shared/document";
export function sculpt(
  state: Landscape,
  x: number,
  y: number,
  radius: number,
  strength: number,
  tool: Brush,
): Landscape {
  const field = tool === "raise" || tool === "lower" ? [...state.bed] : [...state.plants];
  for (
    let row = Math.max(0, Math.floor(y - radius));
    row < Math.min(state.size, y + radius + 1);
    row++
  ) {
    for (
      let col = Math.max(0, Math.floor(x - radius));
      col < Math.min(state.size, x + radius + 1);
      col++
    ) {
      const distance = Math.hypot(col - x, row - y);
      if (distance > radius) continue;
      const index = row * state.size + col;
      const delta = strength * (1 - distance / radius);
      if (tool === "raise") field[index] += delta;
      if (tool === "lower") field[index] = Math.max(0, field[index] - delta);
      if (tool === "plant") field[index] = Math.min(1, field[index] + delta);
      if (tool === "clear") field[index] = Math.max(0, field[index] - delta);
    }
  }
  return tool === "raise" || tool === "lower"
    ? { ...state, bed: field }
    : { ...state, plants: field };
}
