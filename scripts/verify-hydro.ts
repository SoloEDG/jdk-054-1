import { createConfig, rateToLph, xCenter } from "../src/hydro/model.ts";
import { buildRun } from "../src/hydro/engine.ts";
import { SPRING_A_INDEX, SPRING_B_INDEX } from "../src/hydro/types.ts";

const cfg = createConfig();
const started = performance.now();
const run = buildRun(cfg);
console.log(`built ${run.frames.length} frames in ${(performance.now() - started).toFixed(1)} ms`);

function at(hour: number) {
  return run.frames[Math.round(hour / 0.5)].state;
}
for (const h of [0, 6, 12, 17.5, 18, 18.5, 24, 36, 48, 72]) {
  const s = at(h);
  console.log(
    JSON.stringify({
      h: s.timeHours,
      qA_Lph: Number(rateToLph(s.last.springARate).toFixed(2)),
      qB_Lph: Number(rateToLph(s.last.springBRate).toFixed(2)),
      qInf_m3d: Number(s.last.infiltrationRate.toFixed(3)),
      qRiver_m3d: Number(s.last.gwToRiverRate.toFixed(3)),
      qUp_m3d: Number(s.last.upstreamRate.toFixed(3)),
      H_A_C: Number(s.head[2][SPRING_A_INDEX].toFixed(3)),
      H_B_U: Number(s.head[0][SPRING_B_INDEX].toFixed(3)),
      cut: s.cuts[cfg.cutIndex],
      b: {
        rain: Number(s.budget.rain.toFixed(3)),
        up: Number(s.budget.upstreamInflow.toFixed(3)),
        A: Number(s.budget.springA.toFixed(3)),
        B: Number(s.budget.springB.toFixed(3)),
        out: Number(s.budget.surfaceOutflow.toFixed(3)),
        inf: Number(s.budget.infiltration.toFixed(3)),
        river: Number(s.budget.gwToRiver.toFixed(3)),
        dS: Number(s.budget.storageChange.toFixed(3)),
        res: Number(s.budget.residual.toExponential(2)),
      },
    }),
  );
}

const final = run.frames.at(-1)!.state;
console.log("events", run.events);
console.log("cut x", xCenter(cfg.cutIndex), "cutFrame", run.cutFrameIndex);
console.log("final closure residual m3", final.budget.residual);
const qA0 = run.frames[0].state.last.springARate;
const qB0 = run.frames[0].state.last.springBRate;
const qAEnd = final.last.springARate;
const qBEnd = final.last.springBRate;
console.log("initial rates L/h", rateToLph(qA0), rateToLph(qB0));
console.log("final rates L/h", rateToLph(qAEnd), rateToLph(qBEnd));
const peakB = Math.max(...run.frames.map((f) => f.state.last.springBRate));
const peakA = Math.max(...run.frames.map((f) => f.state.last.springARate));
console.log("peaks L/h", rateToLph(peakA), rateToLph(peakB));
const preCutB = at(17.5).last.springBRate;
const postCutB = at(24).last.springBRate;
console.log("B pre/post cut L/h", rateToLph(preCutB), rateToLph(postCutB));
console.log("cut cumulative upward m3", final.budget.cutUpward);
