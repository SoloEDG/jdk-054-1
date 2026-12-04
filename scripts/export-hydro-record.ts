import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createConfig, rateToLph } from "../src/hydro/model.ts";
import { buildRun } from "../src/hydro/engine.ts";
import { buildBudgetCsv, buildHydroRecord } from "../src/hydro/records.ts";
import { summarizeRun } from "../src/hydro/diagnostics.ts";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(scriptDir, "..");
const outputDir = resolve(projectRoot, "records");
mkdirSync(outputDir, { recursive: true });

const config = createConfig();
const run = buildRun(config);
const record = buildHydroRecord(run, new Date().toISOString());
const csv = `﻿${buildBudgetCsv(run)}`;

const jsonPath = resolve(outputDir, "hydro-spring-budget-record.json");
const csvPath = resolve(outputDir, "hydro-spring-budget-timeseries.csv");
writeFileSync(jsonPath, JSON.stringify(record, null, 2), "utf8");
writeFileSync(csvPath, csv, "utf8");

const summary = summarizeRun(run);
const summaryLines = [
  "# 山脚双泉剖面演化记录摘要",
  "",
  `- 情景：降雨 ${config.rainMmPerHour} mm/h × ${config.rainHours} h；第 ${config.cutHour} h 在 x=${((config.cutIndex + 0.5) * 0.25).toFixed(2)} m 挖穿夹水层；总时长 ${config.totalHours} h。`,
  `- 泉 A 初始/最终流量：${summary.qAInitialLph.toFixed(2)} / ${summary.qAFinalLph.toFixed(2)} L/h；峰值 ${summary.qAPeakLph.toFixed(2)} L/h。`,
  `- 泉 B 开挖前雨水尾迹峰：${summary.qBPreCutPeakLph.toFixed(2)} L/h（约 ${summary.qBPreCutPeakHour.toFixed(1)} h）；开挖后二次峰：${summary.qBPostCutPeakLph.toFixed(2)} L/h（约 ${summary.qBPostCutPeakHour.toFixed(1)} h）。`,
  `- 泉 B 关键帧：开挖前 0.5h ${summary.qBBeforeCutLph.toFixed(2)} L/h，开挖后 6h ${summary.qBAfterCutLph.toFixed(2)} L/h，72h ${summary.qBFinalLph.toFixed(2)} L/h。`,
  `- 水量（m³）：降雨 ${summary.rainM3.toFixed(3)}，上游补给 ${summary.upstreamM3.toFixed(3)}，泉 A ${summary.springAM3.toFixed(3)}，泉 B ${summary.springBM3.toFixed(3)}，河槽出流 ${summary.surfaceOutM3.toFixed(3)}，储水变化 ${summary.storageChangeM3.toFixed(3)}。`,
  `- 开挖柱深层上涌累计：${summary.cutUpwardM3.toFixed(3)} m³；最大逐帧平衡残差：${summary.closureResidualMax.toExponential(3)} m³。`,
  `- 无法解析薄层：${config.thinLayers.map((layer) => `${layer.id} ${layer.name}`).join("；")}。`,
  "",
  "完整逐时补排收支见 `hydro-spring-budget-timeseries.csv`；参数、事件、关键剖面和薄层清单见 `hydro-spring-budget-record.json`。",
].join("\n");
writeFileSync(resolve(outputDir, "README.md"), `${summaryLines}\n`, "utf8");

console.log(jsonPath);
console.log(csvPath);
console.log(summaryLines);
console.log("qA final L/h", rateToLph(run.frames.at(-1)!.state.last.springARate));
console.log("qB final L/h", rateToLph(run.frames.at(-1)!.state.last.springBRate));
