import { appendFileSync } from "node:fs";
import { install, resolve } from "./setup.js";
import { run } from "./engine.js";
import { z } from "zod";
const input = (key: string) => process.env["INPUT_" + key.toUpperCase()];
function output(key: string, value: string) {
  if (/[\r\n]/.test(value)) throw Error("unsafe output");
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, key + "=" + value + "\n");
  else console.log(key + "=" + value);
}
async function main() {
  const action =
    process.env.GITHUB_ACTION_PATH?.split(/[\\/]/).pop() ?? process.argv[2];
  if (action === "setup") {
    const selector = input("version") ?? "";
    const token = input("token") || undefined;
    // The downloaded executable inherits the environment.
    delete process.env.INPUT_TOKEN;
    const version = await resolve(selector, token);
    console.log("MANTRA " + selector + " is version " + version);
    const { dir, ...values } = await install(
      version,
      input("digest") || undefined,
    );
    if (/[\r\n]/.test(dir)) throw Error("invalid path");
    if (process.env.GITHUB_PATH)
      appendFileSync(process.env.GITHUB_PATH, dir + "\n");
    for (const [k, v] of Object.entries(values)) output(k, v);
    return;
  }
  if (action !== "check" && action !== "run")
    throw Error("expected setup, run or check");
  const mode =
    action === "check"
      ? z.enum(["integrity", "reproduction"]).parse(input("mode"))
      : undefined;
  const { record, report } = run({
    mode,
    baseline: input("baseline"),
    declaration: input("declaration") || undefined,
    ids: (input("ids") || undefined)?.split(",").map((x) => x.trim()),
  });
  output("report", report);
  output("mode", record.mode);
  const summaries = record.entries.map(({ id, state, accepted, bundle }) => ({
    id,
    state,
    accepted,
    bundle,
  }));
  output("runs", JSON.stringify(summaries));
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        "## MANTRA " + record.mode,
        "",
        record.ok ? "Passed" : "Failed",
        record.error,
        "",
        ...summaries.map(
          (x) =>
            "- " +
            x.id +
            " — " +
            x.state +
            " / " +
            (x.accepted ? "accepted" : "rejected"),
        ),
        "",
      ].join("\n"),
    );
  if (!record.ok) process.exitCode = 1;
}
main().catch((err) => {
  console.error(
    err instanceof z.ZodError
      ? "Invalid action inputs"
      : /^((publisher|explicit|invalid manifest|download digest|unsupported or ambiguous|exact version|invalid version|no published|release lookup|binary version|release download|expected raw) )/.test(
            err.message,
          )
        ? err.message
        : "MANTRA action failed",
  );
  process.exitCode = 1;
});
