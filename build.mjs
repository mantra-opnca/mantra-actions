import { build } from "esbuild";
for (const action of ["setup", "run", "check"]) {
  await build({
    entryPoints: ["src/main.ts"],
    platform: "node",
    bundle: true,
    target: "node24",
    minify: true,
    outfile: action + "/index.cjs",
    define: { "process.env.GITHUB_ACTION_PATH": JSON.stringify(action) },
  });
}
await build({
  entryPoints: ["src/main.ts"],
  platform: "node",
  bundle: true,
  target: "node24",
  minify: true,
  outfile: "dist/local.cjs",
});
