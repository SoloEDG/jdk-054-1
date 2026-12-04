import type { Brush } from "../../../shared/document";
export function TerrainPanel({
  tool,
  choose,
  radius,
  setRadius,
  reset,
}: {
  tool: Brush;
  choose: (tool: Brush) => void;
  radius: number;
  setRadius: (value: number) => void;
  reset: () => void;
}) {
  return (
    <section>
      <h2>地形塑造</h2>
      <div className="segmented">
        <button aria-pressed={tool === "raise"} onClick={() => choose("raise")}>
          抬高山脊
        </button>
        <button aria-pressed={tool === "lower"} onClick={() => choose("lower")}>
          开挖河槽
        </button>
      </div>
      <label>
        笔刷半径 <output>{radius} 格</output>
        <input
          aria-label="笔刷半径"
          type="range"
          min="2"
          max="12"
          value={radius}
          onChange={(event) => setRadius(+event.target.value)}
        />
      </label>
      <button className="subtle" onClick={reset}>
        恢复初始山谷
      </button>
    </section>
  );
}
