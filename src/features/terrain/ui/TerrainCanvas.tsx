import { useEffect, useRef } from "react";
import type { Landscape } from "../../../shared/document";
import { drawLandscape } from "../lib/drawLandscape";
export function TerrainCanvas({
  state,
  layer,
  onPaint,
  label = "地形沙盘",
}: {
  state: Landscape;
  layer: string;
  onPaint?: (x: number, y: number) => void;
  label?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawLandscape(ref.current!, state, layer);
  }, [state, layer]);
  return (
    <canvas
      ref={ref}
      aria-label={label}
      className={onPaint ? "paintable" : ""}
      onPointerDown={(event) => {
        if (!onPaint) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const box = event.currentTarget.getBoundingClientRect();
        onPaint(
          ((event.clientX - box.left) / box.width) * state.size,
          ((event.clientY - box.top) / box.height) * state.size,
        );
      }}
      onPointerMove={(event) => {
        if (!onPaint || !event.buttons) return;
        const box = event.currentTarget.getBoundingClientRect();
        onPaint(
          ((event.clientX - box.left) / box.width) * state.size,
          ((event.clientY - box.top) / box.height) * state.size,
        );
      }}
    />
  );
}
