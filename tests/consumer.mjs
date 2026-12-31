// Helpers for the consumer matrix. Paths come from the runner, so no shell parses them.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { dirname, join, resolve } from "node:path";

const [command, report] = process.argv.slice(2);
const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const record = json(report);
const summary = (r) =>
  r.entries.map(({ id, state, accepted, objective, mode }) => ({
    id,
    state,
    accepted,
    objective,
    mode,
  }));

if (command === "baseline") {
  fs.mkdirSync("baseline");
  fs.copyFileSync(report, join("baseline", "report.json"));
  for (const { id } of record.entries)
    fs.cpSync(
      join(dirname(report), id, "bundle"),
      join("baseline", id, "bundle"),
      { recursive: true },
    );
} else if (command === "local") {
  // The local runner must reach the same outcome as the action did.
  const local = spawnSync(
    process.execPath,
    [resolve("dist/local.cjs"), "run"],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        GITHUB_OUTPUT: "",
        GITHUB_STEP_SUMMARY: "",
        INPUT_DECLARATION: "consumer/workflow.json",
      },
    },
  );
  assert.equal(local.status, 0, "local run failed");
  const path = local.stdout.match(/^report=(.+?)\r?$/m)[1];
  assert.deepEqual(summary(json(path)), summary(record));
} else if (command === "tamper") {
  fs.appendFileSync(join("baseline", "fit", "bundle", "estimates.json"), " ");
} else throw Error("expected baseline, local or tamper");
