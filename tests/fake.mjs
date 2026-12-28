#!/usr/bin/env node
// Small CLI double for testing orchestration without access to a release.
import fs from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
const args = process.argv.slice(2);
const option = (k) => args[args.indexOf(k) + 1];
const hash = (p) =>
  createHash("sha256").update(fs.readFileSync(p)).digest("hex");
const write = (p, x) => fs.writeFileSync(p, JSON.stringify(x));
const project = option("--project");
const step = join(project, "steps", "analysis", "source");
const emit = (x) => console.log(JSON.stringify(x));
const fixture = process.env.TEST_OUTCOME;
if (args[0] === "--version") console.log("mantra 0.1.0");
else if (args[0] === "verify-bundle") {
  const b = args[1];
  emit({
    valid: JSON.parse(
      fs.readFileSync(join(b, "manifest.json")),
    ).artifacts.every((a) => hash(join(b, a.path)) === a.sha256),
  });
} else
  switch (args[1]) {
    case "init":
    case "add-data":
    case "add-model":
      break;
    case "new-step":
      fs.mkdirSync(step, { recursive: true });
      write(join(step, "runtime-policy.json"), {});
      break;
    case "submit":
      if (fixture === "fail" && process.cwd().endsWith("fit")) process.exit(2);
      emit({
        attempt_id: "run-1",
        execution: { state: fixture === "partial" ? "partial" : "completed" },
      });
      break;
    case "materialize": {
      const b = option("--bundle");
      fs.mkdirSync(b);
      const { command } = JSON.parse(fs.readFileSync("analysis.json"));
      const fit = command === "fit",
        path = fit ? "estimates.json" : "simulation.json";
      const execution = { numerical_mode: "strict" };
      write(
        join(b, path),
        fit
          ? {
              objective: fixture === "drift" ? 3 : 2,
              model: {},
              objective_decomposition: { objective_name: "LaplaceContinuous" },
              converged: fixture !== "nonconverged",
              execution,
            }
          : {
              provenance: { execution, replicates: 2, seed: 44, threads: 1 },
              records:
                fixture === "missing"
                  ? [{ replicate: 0 }]
                  : [{ replicate: 0 }, { replicate: 1 }],
            },
      );
      write(join(b, "manifest.json"), {
        command,
        status: "success",
        failures_count: 0,
        artifacts: [{ path, sha256: hash(join(b, path)) }],
      });
      break;
    }
    default:
      process.exit(3);
  }
