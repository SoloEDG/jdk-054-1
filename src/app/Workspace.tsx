import { useState } from "react";
import type { Brush } from "../shared/document";
import { TerrainCanvas, TerrainPanel } from "../features/terrain";
import { RainfallPanel } from "../features/rainfall";
import { RiverPanel } from "../features/river";
import { VegetationPanel } from "../features/vegetation";
import { ReplayPanel } from "../features/replay";
import { useExperiment } from "./useExperiment";
export function Workspace() {
  const experiment = useExperiment();
  const [tool, setTool] = useState<Brush>("raise");
  const [radius, setRadius] = useState(5);
  const [layer, setLayer] = useState("water");
  const [compare, setCompare] = useState(false);
  const { state, initial, frames, cursor, saved } = experiment;
  const oldFrame = saved?.frames[Math.min(cursor, saved.frames.length - 1)];
  return (
    <div className="erosion-app">
      <header>
        <div>
          <span className="eyebrow">LANDSCAPE LAB</span>
          <h1>
            山河之间 <span>地貌侵蚀实验沙盘</span>
          </h1>
        </div>
        <div className="actions">
          <button
            onClick={experiment.step}
            disabled={experiment.running || cursor !== frames.length - 1}
          >
            推进一步
          </button>
          <button
            className="primary"
            disabled={cursor !== frames.length - 1}
            onClick={experiment.toggle}
          >
            {experiment.running ? "暂停演化" : "开始降雨"}
          </button>
        </div>
      </header>
      <main className="erosion-layout">
        <aside>
          <TerrainPanel
            tool={tool}
            choose={setTool}
            radius={radius}
            setRadius={setRadius}
            reset={experiment.fresh}
          />
          <RainfallPanel weather={experiment.weather} update={experiment.setWeather} />
          <VegetationPanel state={state} tool={tool} choose={setTool} />
        </aside>
        <div className="landscape-center">
          <div className="canvas-heading">
            <strong>上游山谷 / 实验 B</strong>
            <span>t = {state.time.toFixed(1)} h</span>
          </div>
          <div className={compare && oldFrame ? "comparison terrain-stage" : "terrain-stage"}>
            <figure>
              <TerrainCanvas
                state={state}
                layer={layer}
                onPaint={
                  state.time === 0 && !experiment.running
                    ? (x, y) => experiment.paint(x, y, radius, tool)
                    : undefined
                }
              />
              <figcaption>
                当前实验 ·{" "}
                {state.time === 0 ? "拖动塑形或种植，准备好后开始降雨" : "蓝色为水流，深绿为植被"}
              </figcaption>
            </figure>
            {compare && oldFrame && (
              <figure>
                <TerrainCanvas state={oldFrame} layer={layer} label="保留实验沙盘" />
                <figcaption>
                  实验 A · {oldFrame.time.toFixed(1)} h · 原降雨{" "}
                  {Math.round(saved!.weather.rain * 300)} mm/h
                </figcaption>
              </figure>
            )}
          </div>
          <ReplayPanel
            frames={frames}
            cursor={cursor}
            seek={experiment.seek}
            saved={saved}
            save={experiment.save}
            reset={experiment.reset}
            compare={() => setCompare((value) => !value)}
          />
        </div>
        <aside>
          <RiverPanel state={state} initial={initial} layer={layer} setLayer={setLayer} />
          <section>
            <h2>试验条件</h2>
            <dl>
              <div>
                <dt>计算网格</dt>
                <dd>64 × 64</dd>
              </div>
              <div>
                <dt>边界</dt>
                <dd>南侧自由出流</dd>
              </div>
              <div>
                <dt>模式</dt>
                <dd>水沙守恒教学模型</dd>
              </div>
            </dl>
          </section>
        </aside>
      </main>
    </div>
  );
}
