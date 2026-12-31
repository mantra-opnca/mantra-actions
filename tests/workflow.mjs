import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import {
  generateKeyPairSync,
  createPublicKey,
  sign,
  createHash,
} from "node:crypto";
const temp = () => fs.mkdtempSync(join(tmpdir(), "ma-test-"));
const fake = resolve("tests/fake.mjs");
const json = (p) => JSON.parse(fs.readFileSync(p));
function workspace() {
  const root = temp();
  fs.cpSync("consumer", root, { recursive: true });
  return root;
}
function execute(root, action = "run", env = {}, ok = true, local = false) {
  const result = spawnSync(
    process.execPath,
    local
      ? [resolve("dist/local.cjs"), action]
      : [resolve(action, "index.cjs")],
    {
      cwd: root,
      encoding: "utf8",
      env: { PATH: process.env.PATH, MANTRA_BIN: fake, ...env },
    },
  );
  assert.equal(result.status, ok ? 0 : 1, result.stderr + result.stdout);
  const report = result.stdout.match(/^report=(.+)$/m)?.[1];
  assert.ok(report);
  const record = json(report);
  assert.equal(record.ok, ok);
  return { record, dir: dirname(report) };
}
async function load(file) {
  const result = await build({
    entryPoints: ["src/" + file + ".ts"],
    bundle: true,
    platform: "node",
    write: false,
    format: "cjs",
  });
  const mod = { exports: {} };
  const { createRequire } = await import("node:module");
  Function(
    "module",
    "require",
    result.outputFiles[0].text,
  )(mod, createRequire(import.meta.url));
  return mod.exports;
}
test("signed raw binary, target and pin verification", async () => {
  const { install } = await load("setup");
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const keys = [publicKey.export({ format: "pem", type: "spki" })];
  const file = fs.readFileSync(fake),
    sha256 = createHash("sha256").update(file).digest("hex");
  const asset = { name: "mantra-linux-x64", platform: "linux-x64", sha256 };
  const get = (assets = [asset], binary = file, bad = false) => {
    const bytes = Buffer.from(
      JSON.stringify({ schema: 1, version: "0.1.0", assets }),
    );
    return async (url) =>
      url.endsWith(".sig")
        ? bad
          ? Buffer.alloc(64)
          : sign(null, bytes, privateKey)
        : url.endsWith(".json")
          ? bytes
          : binary;
  };
  const setup = (fetch, pin, target = "linux-x64") =>
    install("0.1.0", pin, keys, fetch, target);
  const result = await setup(get(), sha256);
  assert.equal(result.digest, sha256);
  assert.ok(fs.existsSync(result.path));
  await assert.rejects(setup(get(), undefined, "darwin-arm64"), /unsupported/);
  await assert.rejects(setup(get([asset, asset])), /ambiguous/);
  await assert.rejects(setup(get(undefined, undefined, true)), /signature/);
  await assert.rejects(setup(get(), "0".repeat(64)), /explicit digest/);
  await assert.rejects(
    setup(get(undefined, Buffer.from("changed"))),
    /download digest/,
  );
  await assert.rejects(
    setup(get([{ ...asset, name: "archive.zip" }])),
    /raw platform/,
  );
  await assert.rejects(install("0.1.0", undefined, []), /trust keys/);
  const unknown = async (url) => {
    const bytes = Buffer.from("{}");
    return url.endsWith(".sig") ? sign(null, bytes, privateKey) : bytes;
  };
  await assert.rejects(setup(unknown), /manifest contents/);
});
test("validation refuses cycles, unknown dependencies, empty selections and unsafe paths", async () => {
  const { order, declaration, analysis } = await load("schema");
  const r = json("consumer/.mantra/actions.json").runs[0];
  const a = { ...r, needs: ["simulation"] },
    b = { ...r, id: "simulation", needs: [] };
  assert.deepEqual(order([a, b], ["fit"]), [b, a]);
  for (const runs of [[a], [a, a], [a, { ...b, needs: ["fit"] }]])
    assert.throws(() => order(runs));
  assert.throws(() => order([b], []));
  assert.throws(() => order([b], ["absent"]));
  assert.throws(() =>
    declaration.parse({
      schema: 1,
      runs: [{ ...r, source: { project: "../x", step: "fit" } }],
    }),
  );
  for (const args of [["--seed", "1;echo"], ["--shell", "1"], []])
    assert.throws(() =>
      analysis.parse({ ...json("consumer/sim.json"), arguments: args }),
    );
  const root = workspace();
  fs.unlinkSync(join(root, "trial.events.json"));
  assert.deepEqual(execute(root, "run", {}, false).record.entries, []);
});
test("local and bundled action agree, integrity and reproduction diverge on drift", () => {
  const root = workspace(),
    opts = { INPUT_IDS: "fit" };
  const a = execute(root, "run", opts);
  assert.deepEqual(a.record, execute(root, "run", opts, true, true).record);
  assert.equal(a.record.entries.length, 1);
  fs.cpSync(a.dir, join(root, "baseline"), { recursive: true });
  const check = (mode, ok = true, outcome = "") =>
    execute(
      root,
      "check",
      {
        ...opts,
        INPUT_BASELINE: "baseline",
        INPUT_MODE: mode,
        TEST_OUTCOME: outcome,
      },
      ok,
    );
  check("integrity", true, "fail");
  check("reproduction");
  const diff = check("reproduction", false, "drift").record.entries[0]
    .differences[0];
  assert.deepEqual([diff.expected, diff.actual], [2, 3]);
  check("integrity");
  fs.appendFileSync(join(root, "baseline/fit/bundle/estimates.json"), " ");
  check("integrity", false);
  fs.unlinkSync(join(root, "baseline/report.json"));
  check("reproduction", false);
});
test("partial, unconverged and incomplete outcomes stay visible", () => {
  for (const outcome of ["partial", "nonconverged", "missing"]) {
    const { record } = execute(
      workspace(),
      "run",
      { TEST_OUTCOME: outcome },
      false,
    );
    assert.equal(record.entries.length, 2);
    if (outcome === "missing")
      assert.equal(record.entries[1].observedReplicates, 1);
    else assert.equal(record.entries[0].accepted, false);
  }
});
test("failure blocks dependents and preserves independent results", () => {
  const root = workspace(),
    file = join(root, ".mantra/actions.json"),
    spec = json(file);
  spec.runs.push({ ...spec.runs[1], id: "dependent", needs: ["fit"] });
  fs.writeFileSync(file, JSON.stringify(spec));
  const result = execute(root, "run", { TEST_OUTCOME: "fail" }, false);
  assert.deepEqual(
    result.record.entries.map((e) => e.state),
    ["failed", "completed", "blocked"],
  );
});
test("justified numeric tolerance includes the boundary", async () => {
  const { compare } = await load("engine");
  const r = {
    id: "x",
    outputs: [
      {
        field: "x",
        tolerance: { absolute: 1, relative: 0, reason: "fixture" },
      },
    ],
  };
  assert.equal(compare(r, { x: 2 }, { x: 3 }).length, 0);
  assert.equal(compare(r, { x: 2 }, { x: 3.1 }).length, 1);
  assert.equal(compare(r, { x: 2 }, { x: 3 }, true).length, 1);
});
test(
  "local MANTRA project and standalone fit, simulation and fresh reproduction",
  { skip: !process.env.REAL_MANTRA },
  () => {
    const root = workspace(),
      opts = { MANTRA_BIN: resolve(process.env.REAL_MANTRA) };
    const a = execute(root, "run", opts);
    fs.cpSync(a.dir, join(root, "baseline"), { recursive: true });
    for (const mode of ["integrity", "reproduction"])
      execute(root, "check", {
        ...opts,
        INPUT_MODE: mode,
        INPUT_BASELINE: "baseline",
      });
    const file = join(root, ".mantra/actions.json"),
      spec = json(file);
    spec.runs = [
      {
        ...spec.runs[0],
        source: { project: "baseline/fit/project", step: "analysis" },
      },
    ];
    fs.writeFileSync(file, JSON.stringify(spec));
    const b = execute(root, "run", opts);
    const value = (x) =>
      json(join(x.dir, "fit/bundle/estimates.json")).objective;
    assert.equal(value(a), value(b));
    const simulation = join(root, "sim.json");
    const req = json(simulation);
    req.arguments.push("--threads", "1");
    fs.writeFileSync(simulation, JSON.stringify(req));
    fs.copyFileSync("consumer/.mantra/actions.json", file);
    const single = execute(root, "run", { ...opts, INPUT_IDS: "simulation" });
    const records = (x) =>
      json(join(x.dir, "simulation/bundle/simulation.json")).records;
    assert.deepEqual(records(a), records(single));
  },
);
test("every production trust key is an Ed25519 public key", async () => {
  const { trustedKeys } = await load("setup");
  for (const key of trustedKeys) {
    assert.match(key, /^-----BEGIN PUBLIC KEY-----/);
    assert.equal(createPublicKey(key).asymmetricKeyType, "ed25519");
  }
});
test("packaged setup refuses an inexact version and leaves PATH alone", () => {
  const file = join(temp(), "path");
  const result = spawnSync(process.execPath, [resolve("setup/index.cjs")], {
    encoding: "utf8",
    env: { INPUT_VERSION: "latest", GITHUB_PATH: file },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /exact version/);
  assert.equal(fs.existsSync(file), false);
});
test("action files expose failures without publishing scientific values", () => {
  const root = workspace();
  const out = join(root, "outputs"),
    summary = join(root, "summary");
  const result = spawnSync(process.execPath, [resolve("run/index.cjs")], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      MANTRA_BIN: fake,
      GITHUB_OUTPUT: out,
      GITHUB_STEP_SUMMARY: summary,
      INPUT_IDS: "",
      TEST_OUTCOME: "nonconverged",
    },
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  const contents = fs.readFileSync(out, "utf8");
  const report = json(contents.match(/^report=(.*)$/m)[1]);
  assert.equal(report.entries.length, 2);
  assert.equal(report.entries[0].converged, false);
  assert.match(fs.readFileSync(summary, "utf8"), /rejected/);
  assert.doesNotMatch(
    contents + fs.readFileSync(summary, "utf8"),
    /objective|trial.events|replicate/,
  );
});
