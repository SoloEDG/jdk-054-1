import type { Experiment, Landscape } from "../../../shared/document";
import { exportRun } from "../lib/exportRun";
export function ReplayPanel({
  frames,
  cursor,
  seek,
  saved,
  save,
  reset,
  compare,
}: {
  frames: Landscape[];
  cursor: number;
  seek: (index: number) => void;
  saved?: Experiment;
  save: () => void;
  reset: () => void;
  compare: () => void;
}) {
  return (
    <section className="replay-panel">
      <h2>
        过程回放 <span>{frames.length} 个时刻</span>
      </h2>
      <input
        aria-label="回放时刻"
        type="range"
        min="0"
        max={frames.length - 1}
        value={cursor}
        onChange={(event) => seek(+event.target.value)}
      />
      <div className="actions">
        <button onClick={save}>保留本次结果</button>
        <button onClick={reset}>同地形重新实验</button>
        <button disabled={!saved} onClick={compare}>
          对比已保留实验
        </button>
        <button disabled={!saved} onClick={() => saved && exportRun(saved)}>
          下载实验
        </button>
      </div>
    </section>
  );
}
