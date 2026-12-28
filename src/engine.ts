import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  lstatSync,
  readdirSync,
  mkdirSync,
  copyFileSync,
  mkdtempSync,
  realpathSync,
} from "node:fs";
import { join, resolve, delimiter, isAbsolute } from "node:path";
import { tmpdir } from "node:os";
import { isDeepStrictEqual } from "node:util";
import { analysis, declaration, order, type Run } from "./schema.js";

const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const digest = (data: Buffer | string) =>
  createHash("sha256").update(data).digest("hex");
const hash = (p: string) => digest(readFileSync(p));
function safe(root: string, name: string) {
  let p = root;
  for (const part of name.split("/")) {
    if (!part || part === "." || part === ".." || /[\\:\0]/.test(part))
      throw new Diagnostic("invalid path");
    p = join(p, part);
    if (lstatSync(p).isSymbolicLink()) throw new Diagnostic("links refused");
  }
  return p;
}
function snapshot(from: string, to?: string) {
  const hashes: Record<string, string> = Object.create(null);
  function walk(p: string, name: string) {
    const stat = lstatSync(p);
    if (stat.isDirectory()) {
      if (to) mkdirSync(join(to, name), { recursive: true });
      for (const x of readdirSync(p).sort())
        walk(join(p, x), name ? name + "/" + x : x);
    } else if (stat.isFile()) {
      if (to) copyFileSync(p, join(to, name));
      hashes[name] = hash(p);
    } else throw new Diagnostic("nonregular input");
  }
  walk(from, "");
  return digest(JSON.stringify(hashes));
}
function binary() {
  const exe = process.platform === "win32" ? "mantra.exe" : "mantra";
  const path =
    process.env.MANTRA_BIN ??
    process.env.PATH?.split(delimiter)
      .filter(isAbsolute)
      .map((d) => join(d, exe))
      .find((p) => existsSync(p));
  if (!path || !isAbsolute(path)) throw new Diagnostic("install MANTRA first");
  return realpathSync(path);
}
class Diagnostic extends Error {}
function invoke(bin: string, dir: string, args: string[]) {
  const result = spawnSync(bin, args, {
    cwd: dir,
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
    env: {
      ...process.env,
      GITHUB_OUTPUT: "",
      GITHUB_PATH: "",
      GITHUB_ENV: "",
      GITHUB_STEP_SUMMARY: "",
    },
  });
  if (result.status !== 0)
    throw new Diagnostic(
      "MANTRA " + (args[0] === "project" ? args[1] : args[0]) + " failed",
    );
  return result.stdout;
}
function prepare(root: string, dir: string, r: Run) {
  const s = r.source;
  const project = join(dir, "project"),
    step = "step" in s ? s.step : "analysis";
  const source = join(project, "steps", step, "source");
  const inputs: Record<string, string> = {};
  mkdirSync(dir);
  if ("project" in s) {
    const original = safe(root, s.project);
    inputs.project = snapshot(original, project);
    const desc = json(join(source, "step.json"));
    if (
      !isDeepStrictEqual(desc.resolver, {
        kind: "relative",
        path: "../../..",
      }) ||
      !isDeepStrictEqual(desc.inputs, {
        analysis: "analysis.json",
        model: "model.json",
        runtime_policy: "runtime-policy.json",
      }) ||
      json(join(project, "project.json")).store.kind !== "local"
    )
      throw new Diagnostic("unsupported project layout");
    for (const f of Object.values(desc.inputs) as string[])
      json(join(source, f));
  } else {
    for (const [key, path] of Object.entries(s)) {
      const file = safe(root, path);
      json(file);
      inputs[key] = hash(file);
      copyFileSync(file, join(dir, key + ".json"));
    }
  }
  const request = analysis.parse(
    json(join("project" in s ? source : dir, "analysis.json")),
  );
  return { r, dir, project, step, source, inputs, request };
}
type Plan = ReturnType<typeof prepare>;
type Entry = {
  id: string;
  state: string;
  accepted: boolean;
  inputs: Plan["inputs"];
  request: Plan["request"];
  bundle?: string;
  bundleDigest?: string;
  objective?: string;
  mode?: string;
  runtime?: unknown;
  converged?: boolean;
  failures?: number;
  threads?: number;
  replicates?: number;
  observedReplicates?: number;
  attempt?: string;
  reason?: string;
  differences?: unknown[];
};
function execute(bin: string, p: Plan, e: Entry) {
  const { project, step, dir, request, source } = p;
  const call = (...args: string[]) => invoke(bin, dir, ["project", ...args]);
  if ("model" in p.r.source) {
    call("init", project, "--name", "actions");
    call("add-data", "--project", project, "events.json", "--name", "trial");
    call("add-model", "--project", project, "model.json", "--name", "base");
    call(
      "new-step",
      "--project",
      project,
      step,
      "--revision",
      "base",
      "--view",
      "trial",
      "--command",
      request.command,
      "--",
      ...request.arguments,
    );
    if (p.r.source.runtime)
      copyFileSync(
        join(dir, "runtime.json"),
        join(source, "runtime-policy.json"),
      );
  }
  e.runtime = json(join(source, "runtime-policy.json"));
  const attempt = JSON.parse(
    call("submit", "--step", join(project, "steps", step), "--wait"),
  );
  e.attempt = attempt.attempt_id;
  if (!["completed", "partial", "failed"].includes(attempt.execution.state))
    throw new Diagnostic("invalid attempt state");
  e.state = attempt.execution.state;
  if (
    !/^[a-z0-9-]+$/.test(attempt.attempt_id) ||
    !["completed", "partial"].includes(e.state)
  )
    throw new Diagnostic("failed attempt");
  const bundle = join(dir, "bundle");
  call(
    "materialize",
    "--project",
    project,
    "--bundle",
    bundle,
    attempt.attempt_id,
  );
  e.bundle = e.id + "/bundle";
  e.bundleDigest = snapshot(bundle);
  const data = inspect(bin, bundle, e);
  return data;
}
function inspect(bin: string, bundle: string, e: Entry) {
  const m = json(join(bundle, "manifest.json"));
  if (
    !JSON.parse(invoke(bin, bundle, ["verify-bundle", bundle])).valid ||
    m.command !== e.request.command
  )
    throw new Diagnostic("invalid evidence");
  const fit = m.command === "fit";
  const file = fit ? "estimates.json" : "simulation.json";
  if (!m.artifacts.some((a: { path: string }) => a.path === file))
    throw new Diagnostic("missing artifact");
  const data = json(join(bundle, file));
  e.failures = m.failures_count;
  e.mode = (fit ? data : data.provenance).execution.numerical_mode;
  if (!e.mode) throw new Diagnostic("missing numerical mode");
  if (fit) {
    e.converged = data.converged;
    e.objective = data.objective_decomposition?.objective_name;
    if (!e.objective || !Number.isFinite(data.objective))
      throw new Diagnostic("missing objective");
  } else {
    e.replicates = data.provenance.replicates;
    const seen = new Set<number>(
      data.records.map((x: { replicate: number }) => x.replicate),
    );
    e.observedReplicates = seen.size;
    e.threads = data.provenance.threads;
    if (
      !Number.isSafeInteger(e.replicates) ||
      [...seen].some((x) => !Number.isInteger(x) || x < 0 || x >= e.replicates!)
    )
      throw new Diagnostic("invalid replicate index");
    const args = e.request.arguments;
    if (
      data.provenance.seed !== Number(args[args.indexOf("--seed") + 1]) ||
      (args.includes("--replicates") &&
        e.replicates !== Number(args[args.indexOf("--replicates") + 1]))
    )
      throw new Diagnostic("simulation provenance mismatch");
  }
  e.accepted =
    e.state === "completed" &&
    m.status === "success" &&
    e.failures === 0 &&
    (fit
      ? e.converged === true
      : e.replicates === e.observedReplicates && !!e.replicates);
  return data;
}
function field(data: any, path: string) {
  for (const key of path.split(".")) {
    if (data == null || !Object.hasOwn(data, key))
      throw new Diagnostic("missing output");
    data = data[key];
  }
  return data;
}
export function compare(
  r: Run,
  before: any,
  after: any,
  strictThreads = false,
) {
  return r.outputs.flatMap((rule) => {
    const expected = field(before, rule.field),
      actual = field(after, rule.field),
      t = rule.tolerance;
    if (t && (!Number.isFinite(expected) || !Number.isFinite(actual)))
      throw new Diagnostic("numeric tolerance required");
    const limit = t ? t.absolute + t.relative * Math.abs(expected) : 0;
    if (!Number.isFinite(limit)) throw new Diagnostic("invalid bound");
    const ok =
      t && !strictThreads
        ? Math.abs(actual - expected) <= limit
        : isDeepStrictEqual(actual, expected);
    return ok ? [] : [{ id: r.id, rule, expected, actual }];
  });
}
export type Options = {
  declaration?: string;
  ids?: string[];
  mode?: "integrity" | "reproduction";
  baseline?: string;
};
export function run(o: Options, root = process.cwd()) {
  const out = mkdtempSync(join(tmpdir(), "mantra-results-"));
  const report = join(out, "report.json");
  const entries: Entry[] = [];
  const record = {
    mode: o.mode ?? "run",
    revision:
      process.env.GITHUB_SHA ||
      spawnSync("git", ["rev-parse", "HEAD"], {
        cwd: root,
        encoding: "utf8",
      }).stdout?.trim() ||
      "unversioned",
    version: "",
    digest: "",
    declaration: "",
    entries,
    ok: false,
    error: "",
  };
  try {
    const path = safe(root, o.declaration ?? ".mantra/actions.json");
    const spec = declaration.parse(json(path));
    record.declaration = hash(path);
    const selected = order(spec.runs, o.ids);
    const bin = binary();
    record.version = invoke(bin, out, ["--version"]).trim();
    record.digest = hash(bin);
    const base = o.mode && o.baseline ? safe(root, o.baseline) : undefined;
    const prior = base ? json(safe(base, "report.json")) : undefined;
    if (
      o.mode &&
      (!prior ||
        prior.declaration !== record.declaration ||
        prior.mode !== "run" ||
        (o.mode === "reproduction" && prior.digest !== record.digest))
    )
      throw new Diagnostic("baseline missing or incompatible");
    const plans = selected.map((r) => prepare(root, join(out, r.id), r));
    for (const p of plans) {
      const { r } = p;
      const e: Entry = {
        id: r.id,
        state: "pending",
        accepted: false,
        inputs: p.inputs,
        request: p.request,
      };
      entries.push(e);
      if (r.needs.some((id) => !entries.find((x) => x.id === id)?.accepted)) {
        e.state = "blocked";
        continue;
      }
      try {
        let expected: unknown, reference: Entry | undefined;
        if (base) {
          const ref: Entry = prior.entries.find((x: Entry) => x.id === r.id);
          reference = ref;
          const folder = safe(base, r.id + "/bundle");
          if (
            prior.entries.filter((x: Entry) => x.id === r.id).length !== 1 ||
            !ref?.accepted ||
            !isDeepStrictEqual(ref.inputs, p.inputs) ||
            !isDeepStrictEqual(ref.request, p.request) ||
            snapshot(folder) !== ref.bundleDigest
          )
            throw new Diagnostic("baseline mismatch");
          expected = inspect(bin, folder, ref);
          if (!ref.accepted) throw new Diagnostic("unaccepted baseline");
          r.outputs.forEach((x) => field(expected, x.field));
          if (o.mode === "integrity") {
            Object.assign(e, { state: "verified", accepted: true });
            continue;
          }
        }
        const actual = execute(bin, p, e);
        r.outputs.forEach((x) => field(actual, x.field));
        if (!e.accepted)
          e.reason = "scientific acceptance failed or incomplete execution";
        if (reference) {
          if (reference.mode !== e.mode || reference.objective !== e.objective)
            throw new Diagnostic("numerical mode or objective mismatch");
          e.differences = compare(
            r,
            expected,
            actual,
            e.mode === "strict" && reference.threads !== e.threads,
          );
          if (e.differences.length) {
            e.accepted = false;
            e.reason = "declared outputs differ";
          }
        }
      } catch (error) {
        e.reason =
          error instanceof Diagnostic
            ? error.message
            : "execution or evidence validation failed";
        if (e.state === "pending") e.state = "failed";
        e.accepted = false;
      }
    }
    record.ok = entries.every((x) => x.accepted);
  } catch (error) {
    record.error =
      error instanceof Diagnostic
        ? error.message
        : "preflight failed: check declaration, inputs, CLI and baseline";
  }
  writeFileSync(report, JSON.stringify(record, null, 2), { mode: 0o600 });
  return { report, record };
}
