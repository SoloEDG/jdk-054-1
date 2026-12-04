import { useEffect, useRef, useState } from "react";
import type { Brush, Experiment, Landscape, Weather } from "../shared/document";
import { copyLandscape } from "../shared/grid";
import { initialLandscape, sculpt } from "../features/terrain";
import { addRain } from "../features/rainfall";
import { erode, transport } from "../features/river";
import { vegetationResistance } from "../features/vegetation";
import { appendFrame, replayFrame } from "../features/replay";
export function useExperiment() {
  const [initial, setInitial] = useState(initialLandscape);
  const [frames, setFrames] = useState<Landscape[]>(() => [copyLandscape(initial)]);
  const [cursor, setCursor] = useState(0);
  const [running, setRunning] = useState(false);
  const [weather, setWeather] = useState<Weather>({ rain: 0.065, evaporation: 0.002 });
  const [saved, setSaved] = useState<Experiment>();
  const current = useRef(frames[0]);
  function step() {
    let next = addRain(current.current, weather, 0.4);
    next = transport(next, 0.4);
    next = erode(next, vegetationResistance(next), 0.4);
    next = { ...next, time: next.time + 0.4 };
    current.current = next;
    setFrames((previous) => {
      const updated = appendFrame(previous, next);
      setCursor(updated.length - 1);
      return updated;
    });
  }
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(step, 90);
    return () => clearInterval(timer);
  }, [running, weather]);
  function reset(base = initial) {
    setRunning(false);
    current.current = copyLandscape(base);
    setFrames([copyLandscape(base)]);
    setCursor(0);
  }
  function paint(x: number, y: number, radius: number, tool: Brush) {
    if (running || current.current.time > 0) return;
    const next = sculpt(current.current, x, y, radius, 0.25, tool);
    current.current = next;
    setInitial(copyLandscape(next));
    setFrames([next]);
  }
  return {
    initial,
    frames,
    cursor,
    running,
    weather,
    saved,
    state: replayFrame(frames, cursor),
    toggle: () => setRunning((value) => !value),
    step,
    setWeather,
    paint,
    seek: (index: number) => {
      setRunning(false);
      setCursor(index);
    },
    reset: () => reset(),
    fresh: () => {
      const next = initialLandscape();
      setInitial(next);
      reset(next);
    },
    save: () =>
      setSaved({
        name: "实验 A",
        initial: copyLandscape(initial),
        frames: copyLandscape(frames),
        weather: { ...weather },
      }),
  };
}
