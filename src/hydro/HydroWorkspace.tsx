import { useEffect, useMemo, useState, useDeferredValue, type ReactNode } from "react";
import { ProfileView } from "./ProfileView";
import { BudgetChart, BudgetLegend, SpringTailChart } from "./Charts";
import { buildRun, nearestFrameIndex } from "./engine";
import {
  createConfig,
  formatNumber,
  poreCapacityM3,
  rateToLph,
  xCenter,
} from "./model";
import { diagnoseColumn, sourceExplanation, summarizeRun } from "./diagnostics";
import { downloadHydroCsv, downloadHydroJson } from "./records";
import {
  SPRING_A_INDEX,
  SPRING_B_INDEX,
  SPRING_ELEV,
  type HydroConfig,
  type LayerId,
} from "./types";

const CUT_LOCATIONS: Array<{ index: number; label: string }> = [
  { index: 35, label: "35 · 泉 B 上游 0.50 m（默认）" },
  { index: 37, label: "37 · 泉 B 口正下方" },
  { index: 33, label: "33 · A、B 泉之间" },
  { index: 28, label: "28 · 泉 A 天然泉脉处" },
  { index: 20, label: "20 · 上游山坡夹层" },
  { index: 42, label: "42 · 河槽侧夹层" },
];

function phaseLabel(timeHours: number, config: HydroConfig): string {
  if (timeHours < config.rainHours - 1e-6) return "降雨下渗中";
  if (config.cutEnabled && timeHours < config.cutHour - 1e-6) return "停雨后退水 · 开挖前";
  if (config.cutEnabled) return "挖穿夹层后 · 重连通演化";
  return "停雨后退水";
}

function Toggle({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="toggle-row">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{children}</span>
    </label>
  );
}

function LayerNumberInput({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="layer-number">
      <span>{label}</span>
      <input
        type="number"
        value={Number(value.toFixed(4))}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (Number.isFinite(next)) onChange(next);
        }}
      />
    </label>
  );
}

export function HydroWorkspace() {
  const [config, setConfig] = useState<HydroConfig>(() => createConfig());
  const deferredConfig = useDeferredValue(config);
  const run = useMemo(() => buildRun(deferredConfig), [deferredConfig]);

  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(2);
  const [mode, setMode] = useState<"inspect" | "cut">("inspect");
  const [selectedIndex, setSelectedIndex] = useState(SPRING_B_INDEX);
  const [showHead, setShowHead] = useState(true);
  const [showSaturation, setShowSaturation] = useState(true);
  const [showArrows, setShowArrows] = useState(true);

  const lastIndex = run.frames.length - 1;
  const frame = run.frames[Math.min(cursor, lastIndex)];
  const state = frame.state;
  const column = diagnoseColumn(state, run.geometry, run.config, selectedIndex);
  const summary = useMemo(() => summarizeRun(run), [run]);
  const explanation = sourceExplanation(run, cursor);
  const rebuilding = config !== deferredConfig;

  useEffect(() => {
    setCursor(0);
  }, [run]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      setCursor((current) => Math.min(current + speed, run.frames.length - 1));
    }, 90);
    return () => window.clearInterval(timer);
  }, [playing, speed, run]);

  useEffect(() => {
    if (cursor >= lastIndex) setPlaying(false);
  }, [cursor, lastIndex]);

  const seekTime = (time: number) => {
    setPlaying(false);
    setCursor(nearestFrameIndex(run.frames, time));
  };

  const restart = () => {
    setCursor(0);
    setPlaying(true);
  };

  const stepForward = () => {
    setPlaying(false);
    setCursor((current) => Math.min(current + 1, lastIndex));
  };

  const updateConfig = (patch: Partial<HydroConfig>) => {
    setConfig((current) => ({ ...current, ...patch }));
  };

  const updateLayer = (layer: LayerId, key: "porosity" | "storage" | "kh" | "kv", value: number) => {
    const ranges: Record<"porosity" | "storage" | "kh" | "kv", [number, number]> = {
      porosity: [0.02, 0.6],
      storage: [0.001, 0.6],
      kh: [0.001, 30],
      kv: [0.001, 30],
    };
    const [min, max] = ranges[key];
    const clamped = Math.min(max, Math.max(min, value));
    setConfig((current) => ({
      ...current,
      layers: {
        ...current.layers,
        [layer]: { ...current.layers[layer], [key]: clamped },
      },
    }));
  };

  const pickCutColumn = (index: number) => {
    setSelectedIndex(index);
    updateConfig({ cutEnabled: true, cutIndex: index });
  };

  const resetDefault = () => {
    setConfig(createConfig());
    setSelectedIndex(SPRING_B_INDEX);
    setMode("inspect");
    setCursor(0);
    setPlaying(true);
  };

  const closureOk = Math.abs(state.budget.residual) < 1e-6;
  const peakARate = summary.qAPeakLph / rateToLph(1);
  const peakBRate = summary.qBPeakLph / rateToLph(1);
  const aPercent = Math.min(100, (state.last.springARate / Math.max(peakARate, 1e-6)) * 100);
  const bPercent = Math.min(100, (state.last.springBRate / Math.max(peakBRate, 1e-6)) * 100);

  return (
    <div className="hydro-app">
      <header className="hydro-header">
        <div className="hydro-title-block">
          <span className="eyebrow">GROUNDWATER SANDBOX · SECTION A–A′</span>
          <h1>
            山脚泉流 <span>多层砂盘地下水演化实验室</span>
          </h1>
          <p className="header-sub">
            可透水砂层、弱透水夹水层与不透水底板同剖面核算；两个泉口同高程对照，观察雨后尾迹、绕流路径与挖穿夹层后的重新连通。
          </p>
        </div>
        <div className="header-actions">
          <button className="primary" onClick={() => (cursor >= lastIndex ? restart() : setPlaying((v) => !v))}>
            {playing ? "暂停回放" : cursor >= lastIndex ? "从头播放" : "播放演化"}
          </button>
          <button onClick={stepForward} disabled={cursor >= lastIndex}>单帧</button>
          <button onClick={restart}>从头回放</button>
          <button className="download-btn" onClick={() => downloadHydroJson(run)}>下载 JSON 记录</button>
          <button className="download-btn" onClick={() => downloadHydroCsv(run)}>下载 CSV 收支</button>
        </div>
      </header>

      <main className="hydro-layout">
        <aside className="side-panel left-panel">
          <section className="control-section">
            <h2>降雨情景 <span>{rebuilding ? "重算中…" : "已同步"}</span></h2>
            <label className="range-label">
              <span>降雨强度</span>
              <output>{config.rainMmPerHour} mm/h</output>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={config.rainMmPerHour}
                onChange={(event) => updateConfig({ rainMmPerHour: Number(event.target.value) })}
              />
            </label>
            <label className="range-label">
              <span>降雨历时</span>
              <output>{config.rainHours} h</output>
              <input
                type="range"
                min={0}
                max={12}
                step={1}
                value={config.rainHours}
                onChange={(event) => updateConfig({ rainHours: Number(event.target.value) })}
              />
            </label>
            <p className="hint">默认 30 mm/h × 6 h；第 6 h 停雨，之后连续退水至 72 h。</p>
          </section>

          <section className="control-section">
            <h2>开挖夹层</h2>
            <Toggle checked={config.cutEnabled} onChange={(value) => updateConfig({ cutEnabled: value })}>
              启用 18 h 挖穿事件
            </Toggle>
            <label className="range-label">
              <span>开挖时刻</span>
              <output>{config.cutHour} h</output>
              <input
                type="range"
                min={0}
                max={48}
                step={1}
                value={config.cutHour}
                disabled={!config.cutEnabled}
                onChange={(event) => updateConfig({ cutHour: Number(event.target.value) })}
              />
            </label>
            <label className="select-label">
              <span>开挖柱位置</span>
              <select
                value={config.cutIndex}
                onChange={(event) => pickCutColumn(Number(event.target.value))}
              >
                {CUT_LOCATIONS.map((location) => (
                  <option key={location.index} value={location.index}>
                    {location.label}（x={xCenter(location.index).toFixed(2)} m）
                  </option>
                ))}
              </select>
            </label>
            <div className="mode-switch vertical">
              <button
                className={mode === "inspect" ? "active" : ""}
                onClick={() => setMode("inspect")}
              >
                检查剖面柱
              </button>
              <button
                className={mode === "cut" ? "active orange" : ""}
                onClick={() => setMode("cut")}
              >
                点选开挖位置
              </button>
            </div>
            <p className="hint">
              {mode === "cut"
                ? "在右侧剖面图点击任意 x 柱，即把该柱设为挖穿位置并重新核算整条演化。"
                : "点击剖面可查看该柱水头、饱和率和层间交换方向；切换到开挖工具可改选位置。"}
            </p>
          </section>

          <section className="control-section">
            <h2>分层参数 <span>孔隙容量 / K</span></h2>
            {(["upper", "aquitard", "confined"] as LayerId[]).map((layerId) => {
              const layer = config.layers[layerId];
              const capacity = poreCapacityM3(config, run.geometry, layerId);
              return (
                <div className="layer-card" key={layerId} style={{ borderLeftColor: layer.color }}>
                  <div className="layer-card-head">
                    <strong>{layer.name}</strong>
                    <span>孔隙容量 {formatNumber(capacity, 2)} m³</span>
                  </div>
                  <div className="layer-input-grid">
                    <LayerNumberInput label="孔隙 n" value={layer.porosity} min={0.02} max={0.6} step={0.01} onChange={(v) => updateLayer(layerId, "porosity", v)} />
                    <LayerNumberInput label="储水 S" value={layer.storage} min={0.001} max={0.6} step={0.01} onChange={(v) => updateLayer(layerId, "storage", v)} />
                    <LayerNumberInput label="Kh m/d" value={layer.kh} min={0.001} max={30} step={0.001} onChange={(v) => updateLayer(layerId, "kh", v)} />
                    <LayerNumberInput label="Kv m/d" value={layer.kv} min={0.001} max={30} step={0.001} onChange={(v) => updateLayer(layerId, "kv", v)} />
                  </div>
                </div>
              );
            })}
          </section>

          <section className="control-section">
            <h2>显示与重置</h2>
            <Toggle checked={showHead} onChange={setShowHead}>显示三层水头线</Toggle>
            <Toggle checked={showSaturation} onChange={setShowSaturation}>显示饱和范围</Toggle>
            <Toggle checked={showArrows} onChange={setShowArrows}>显示交换方向箭头</Toggle>
            <button className="full subtle-btn" onClick={resetDefault}>恢复默认对照情景</button>
          </section>
        </aside>

        <section className="center-panel">
          <div className="profile-card">
            <div className="card-heading">
              <div>
                <strong>A–A′ 山脚—河槽纵剖面</strong>
                <span className="time-badge">
                  t = {frame.t.toFixed(1)} h · {phaseLabel(frame.t, run.config)}
                </span>
              </div>
              <div className="legend-inline">
                <span><i className="dot upper" />表层砂</span>
                <span><i className="dot aquitard" />夹水层</span>
                <span><i className="dot confined" />承压砂</span>
                <span><i className="dot base" />底板</span>
                {showHead && (
                  <>
                    <span><i className="line-swatch" style={{ background: "#075985" }} />H 表层</span>
                    <span><i className="line-swatch line-dashed" style={{ color: "#7c3aed" }} />H 夹水</span>
                    <span><i className="line-swatch" style={{ background: "#1d4ed8" }} />H 承压</span>
                  </>
                )}
              </div>
            </div>

            <ProfileView
              run={run}
              frameIndex={cursor}
              selectedIndex={selectedIndex}
              mode={mode}
              showHead={showHead}
              showSaturation={showSaturation}
              showArrows={showArrows}
              onSelectColumn={setSelectedIndex}
              onPickCutColumn={pickCutColumn}
            />

            <div className="timeline">
              <div className="timeline-controls">
                <button className="primary small" onClick={() => (cursor >= lastIndex ? restart() : setPlaying((v) => !v))}>
                  {playing ? "⏸ 暂停" : "▶ 播放"}
                </button>
                <button className="small" onClick={stepForward}>步进 0.5h</button>
                <button className="small" onClick={restart}>↺ 起点</button>
                <label className="speed-select">
                  速度
                  <select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
                    <option value={1}>慢（0.5h/帧）</option>
                    <option value={2}>标准（1h/ tick）</option>
                    <option value={4}>快（2h/tick）</option>
                  </select>
                </label>
                <span className="timeline-hint">拖动时间轴或点击曲线可回放到任意帧；橙色标记为开挖。</span>
              </div>
              <input
                className="time-range"
                type="range"
                min={0}
                max={lastIndex}
                step={1}
                value={cursor}
                aria-label="演化时间轴"
                onChange={(event) => {
                  setPlaying(false);
                  setCursor(Number(event.target.value));
                }}
              />
              <div className="timeline-ticks">
                <span>0h</span>
                <span style={{ left: `${(run.config.rainHours / run.config.totalHours) * 100}%` }}>停雨 {run.config.rainHours}h</span>
                {run.config.cutEnabled && (
                  <span className="cut-tick" style={{ left: `${(run.config.cutHour / run.config.totalHours) * 100}%` }}>
                    开挖 {run.config.cutHour}h
                  </span>
                )}
                <span style={{ right: 0 }}>72h</span>
              </div>
            </div>
          </div>

          <div className="charts-grid">
            <figure className="chart-card spring-chart-card">
              <figcaption>
                <strong>同高程双泉停雨后尾迹</strong>
                <span>独立纵轴 · 点击跳转</span>
              </figcaption>
              <SpringTailChart run={run} frameIndex={cursor} onSeekTime={seekTime} />
              <div className="chart-note">
                泉 A 与上游承压砂层连通，尾迹近平台；泉 B 仅靠当地雨水，先起峰再退水。开挖后 B 获得深层补给，形成二次长尾。
              </div>
            </figure>
            <figure className="chart-card budget-chart-card">
              <figcaption>
                <strong>补排收支与储水演化</strong>
                <span>累计体积 m³</span>
              </figcaption>
              <BudgetChart run={run} frameIndex={cursor} onSeekTime={seekTime} />
              <BudgetLegend />
            </figure>
          </div>
        </section>

        <aside className="side-panel right-panel">
          <section className="readings-section">
            <h2>泉口实时流量 <span>z={SPRING_ELEV.toFixed(2)} m 同高</span></h2>
            <div className="spring-card spring-a">
              <div className="spring-card-top">
                <span className="spring-name">泉 A · 承压对照</span>
                <strong>{rateToLph(state.last.springARate).toFixed(2)} <small>L/h</small></strong>
              </div>
              <div className="flow-bar"><i style={{ width: `${aPercent}%` }} /></div>
              <p>连接上游承压砂层与 TL-01 天然泉脉；累计排出 {formatNumber(state.budget.springA, 2)} m³，峰值 {formatNumber(summary.qAPeakLph, 1)} L/h。</p>
            </div>
            <div className="spring-card spring-b">
              <div className="spring-card-top">
                <span className="spring-name">泉 B · 雨水对照</span>
                <strong>{rateToLph(state.last.springBRate).toFixed(2)} <small>L/h</small></strong>
              </div>
              <div className="flow-bar"><i style={{ width: `${bPercent}%` }} /></div>
              <p>
                仅接表层透水砂；累计排出 {formatNumber(state.budget.springB, 2)} m³。雨水尾迹峰 {formatNumber(summary.qBPreCutPeakLph, 2)} L/h（约 {summary.qBPreCutPeakHour.toFixed(1)} h）；
                开挖后二次峰 {formatNumber(summary.qBPostCutPeakLph, 2)} L/h（约 {summary.qBPostCutPeakHour.toFixed(1)} h）。开挖前 {formatNumber(summary.qBBeforeCutLph, 2)}、开挖后 6h {formatNumber(summary.qBAfterCutLph, 2)} L/h。
              </p>
            </div>
          </section>

          <section className="budget-section">
            <h2>同账补排收支</h2>
            <div className="balance-equation">Δ储水 = 降雨 + 上游补给 − 泉A − 泉B − 河槽出流</div>
            <dl className="budget-list">
              <div><dt>降雨输入</dt><dd>{formatNumber(state.budget.rain, 3)} m³</dd></div>
              <div><dt>上游承压补给</dt><dd>{formatNumber(state.budget.upstreamInflow, 3)} m³</dd></div>
              <div><dt>泉 A 排出</dt><dd className="blue-text">−{formatNumber(state.budget.springA, 3)} m³</dd></div>
              <div><dt>泉 B 排出</dt><dd className="cyan-text">−{formatNumber(state.budget.springB, 3)} m³</dd></div>
              <div><dt>河槽出流</dt><dd className="orange-text">−{formatNumber(state.budget.surfaceOutflow, 3)} m³</dd></div>
              <div><dt>降雨 gross 入渗</dt><dd>{formatNumber(state.budget.infiltrationGross, 3)} m³</dd></div>
              <div><dt>地下水回河 gross</dt><dd>{formatNumber(state.budget.gwToRiverGross, 3)} m³</dd></div>
              <div><dt>开挖柱深层上涌</dt><dd className="orange-text">{formatNumber(state.budget.cutUpward, 3)} m³</dd></div>
              <div><dt>储水变化</dt><dd className="green-text">{formatNumber(state.budget.storageChange, 3)} m³</dd></div>
              <div><dt>水量平衡残差</dt><dd className={closureOk ? "ok-text" : "bad-text"}>{state.budget.residual.toExponential(2)} m³</dd></div>
            </dl>
            <div className={`closure-badge ${closureOk ? "ok" : "bad"}`}>
              {closureOk ? "✓ 逐帧守恒：残差小于 10⁻⁶ m³" : "⚠ 收支残差偏大，请检查参数"}
            </div>
            <button className="full primary" onClick={() => downloadHydroJson(run)}>下载完整收支 JSON</button>
            <button className="full subtle-btn" onClick={() => downloadHydroCsv(run)}>下载逐时 CSV</button>
          </section>

          <section className="column-section">
            <h2>选中剖面柱诊断</h2>
            <label className="range-label compact">
              <span>x = {column.x.toFixed(2)} m（第 {selectedIndex + 1} 柱）</span>
              <output>{column.cut ? "已开挖" : "完整层序"}</output>
              <input
                type="range"
                min={0}
                max={47}
                step={1}
                value={selectedIndex}
                onChange={(event) => setSelectedIndex(Number(event.target.value))}
              />
            </label>
            <div className="column-surface">
              地表/河底 {column.surface.toFixed(2)} m；积水 {column.pondDepth.toFixed(3)} m；地表水头 {column.surfaceHead.toFixed(2)} m。
            </div>
            <table className="column-table">
              <thead>
                <tr><th>层</th><th>水头</th><th>饱和</th><th>下层交换</th></tr>
              </thead>
              <tbody>
                {column.layers.map((layer) => (
                  <tr key={layer.id}>
                    <td><i className="table-dot" style={{ background: config.layers[layer.id].color }} />{layer.name.replace("层", "")}</td>
                    <td>{layer.head.toFixed(2)}</td>
                    <td>{(layer.saturation * 100).toFixed(0)}%</td>
                    <td className={layer.verticalDirection === "down" ? "dir-down" : layer.verticalDirection === "up" ? "dir-up" : ""}>
                      {layer.id === "confined" ? "底板封闭" : `${layer.verticalDirection === "down" ? "↓" : layer.verticalDirection === "up" ? "↑" : "·"} ${rateToLph(layer.verticalDownRate).toFixed(1)} L/h`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">
              地表—表层交换 {rateToLph(column.surfaceExchangeRate).toFixed(1)} L/h（正为下渗）；
              {column.cut ? `开挖直通交换 ${rateToLph(column.cutRate).toFixed(1)} L/h（正为向下）。` : "该柱未开挖，夹层交换受低 Kv 限制。"}
            </p>
          </section>

          <section className={`source-section source-${explanation.tag}`}>
            <h2>回放溯源</h2>
            <strong>{explanation.title}</strong>
            <p>{explanation.body}</p>
          </section>

          <section className="thin-section">
            <h2>无法解析的薄层 / 亚网格</h2>
            {config.thinLayers.map((thin) => (
              <div className="thin-item" key={thin.id}>
                <div><strong>{thin.id}</strong><span>{thin.name}</span></div>
                <p>{thin.location}；厚度约 {thin.thicknessM} m；方式：{thin.resolution}</p>
                <p>{thin.note}</p>
              </div>
            ))}
          </section>
        </aside>
      </main>

      <footer className="hydro-footer">
        <span>模型为可交互教学尺度的有限体积多层剖面：参数单位为 m、m/d、m³；记录同时写入补排收支、事件、关键剖面与亚网格薄层清单。</span>
        <span>生成时刻数据对应 t = {frame.t.toFixed(1)} h / 72 h · 最大守恒残差 {summary.closureResidualMax.toExponential(1)} m³</span>
      </footer>
    </div>
  );
}
