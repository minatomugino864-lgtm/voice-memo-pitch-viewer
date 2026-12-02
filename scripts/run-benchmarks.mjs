import {
  checkThresholds,
  evaluateSample,
  formatMetrics,
  loadManifest,
} from "../benchmarks/metrics.mjs";

const manifest = loadManifest();
const metrics = manifest.samples.map(evaluateSample);

for (const item of metrics) {
  console.log(formatMetrics(item));
}

const failures = metrics.flatMap((item) =>
  checkThresholds(item).map((name) => ({ id: item.id, name })),
);
if (failures.length) {
  console.error(`\n${failures.length} benchmark threshold failure(s):`);
  for (const failure of failures) {
    console.error(`- ${failure.id}: ${failure.name}`);
  }
  process.exitCode = 1;
} else {
  console.log("\nAll benchmark thresholds passed.");
}
