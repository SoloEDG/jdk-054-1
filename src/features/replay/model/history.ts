import type { Landscape } from "../../../shared/document";
import { copyLandscape } from "../../../shared/grid";
export function appendFrame(frames: Landscape[], state: Landscape) {
  return [...frames, copyLandscape(state)].slice(-601);
}
export function replayFrame(frames: Landscape[], index: number) {
  return frames[Math.max(0, Math.min(frames.length - 1, index))];
}
