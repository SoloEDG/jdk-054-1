import { createConfig, rateToLph } from "../src/hydro/model.ts";
import { buildRun } from "../src/hydro/engine.ts";

function summarize(label: string, overrides: Parameters<typeof createConfig>[0] = {}) {
  const cfg = createConfig({ rainMmPerHour: 32, ...overrides });
  cfg.layers.upper.storage = 0.14;
  cfg.springConductance = 0.8;
  const run = buildRun(cfg);
  const q = (h: number, key: "springARate" | "springBRate") =>
    rateToLph(run.frames[Math.round(h / 0.5)].state.last[key]);
  const peakB = Math.max(...run.frames.map((f) => rateToLph(f.state.last.springBRate)));
  const peakA = Math.max(...run.frames.map((f) => rateToLph(f.state.last.springARate)));
  console.log(
    label,
    JSON.stringify({
      peakA: peakA.toFixed(2),
      peakB: peakB.toFixed(2),
      B: [0, 3, 6, 9, 12, 15, 17.5, 18, 18.5, 20, 24, 30, 36, 48, 60, 72].map((h) => [
        h,
        Number(q(h, "springBRate").toFixed(2)),
      ]),
      A: [0, 6, 18, 24, 48, 72].map((h) => [h, Number(q(h, "springARate").toFixed(2))]),
      hB: [6, 12, 18, 24, 36, 72].map((h) => Number(run.frames[Math.round(h / 0.5)].state.head[0][37].toFixed(3))),
      cutUp: Number(run.frames.at(-1)!.state.budget.cutUpward.toFixed(3)),
      residual: Math.max(...run.frames.map((f) => Math.abs(f.state.budget.residual))),
    }),
  );
}

summarize("cut-default-35");
summarize("no-cut", { cutEnabled: false });
summarize("cut-33", { cutIndex: 33 });
summarize("cut-37-at-B", { cutIndex: 37 });
summarize("cut-28-at-A", { cutIndex: 28 });
