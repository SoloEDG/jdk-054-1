import type { Brush, Landscape } from "../../../shared/document";
import { vegetationCoverage } from "../lib/coverage";
export function VegetationPanel({
  state,
  tool,
  choose,
}: {
  state: Landscape;
  tool: Brush;
  choose: (tool: Brush) => void;
}) {
  return (
    <section>
      <h2>
        植被配置 <span>{(vegetationCoverage(state.plants) * 100).toFixed(1)}%</span>
      </h2>
      <div className="segmented">
        <button aria-pressed={tool === "plant"} onClick={() => choose("plant")}>
          种植草坡
        </button>
        <button aria-pressed={tool === "clear"} onClick={() => choose("clear")}>
          移除植被
        </button>
      </div>
      <p>覆盖越密，坡面的冲刷越慢。</p>
    </section>
  );
}
