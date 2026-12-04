import type { Landscape } from "../../../shared/document";
import { landscapeBudget } from "../lib/budget";
export function RiverPanel({
  state,
  initial,
  layer,
  setLayer,
}: {
  state: Landscape;
  initial: Landscape;
  layer: string;
  setLayer: (layer: string) => void;
}) {
  const budget = landscapeBudget(state, initial);
  return (
    <section>
      <h2>河流演化</h2>
      <div className="segmented">
        <button aria-pressed={layer === "water"} onClick={() => setLayer("water")}>
          积水
        </button>
        <button aria-pressed={layer === "flow"} onClick={() => setLayer("flow")}>
          流路
        </button>
      </div>
      <dl>
        <div>
          <dt>地表存水</dt>
          <dd data-testid="water">{budget.water.toFixed(2)}</dd>
        </div>
        <div>
          <dt>悬浮泥沙</dt>
          <dd data-testid="sediment">{budget.sediment.toFixed(3)}</dd>
        </div>
        <div>
          <dt>输出泥沙</dt>
          <dd>{state.outSediment.toFixed(3)}</dd>
        </div>
        <div>
          <dt>固体守恒残差</dt>
          <dd data-testid="mass-error">{budget.solidError.toExponential(1)}</dd>
        </div>
      </dl>
    </section>
  );
}
