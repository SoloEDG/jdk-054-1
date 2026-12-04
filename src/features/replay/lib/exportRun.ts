import type { Experiment } from "../../../shared/document";
export function exportRun(run: Experiment) {
  const blob = new Blob([JSON.stringify({ version: 1, ...run })], { type: "application/json" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "erosion-experiment.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
