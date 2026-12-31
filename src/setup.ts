import { z } from "zod";
import { verify, createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";

// Add reviewed production public keys here (PEM SubjectPublicKeyInfo, Ed25519),
// then run `npm run build` and commit the four bundles. See docs/releases.md.
export const trustedKeys: string[] = [
  "-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAFGB1DqJbYF93puQ2/Gql9pYagIKHvkgcwiQFBzGcWFU=\n-----END PUBLIC KEY-----\n",
];
const sha = z.string().regex(/^[a-f0-9]{64}$/);
const manifest = z.strictObject({
  schema: z.literal(1),
  version: z.string(),
  assets: z.array(
    z.strictObject({
      platform: z.string(),
      name: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]+$/),
      sha256: sha,
    }),
  ),
});
async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(600000) });
  if (!response.ok) throw Error("release download failed");
  return Buffer.from(await response.arrayBuffer());
}
export async function install(
  version: string,
  pin?: string,
  keys = trustedKeys,
  get = download,
  target = process.platform + "-" + process.arch,
) {
  if (!/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(version))
    throw Error("exact version required");
  if (!keys.length) throw Error("publisher trust keys pending public releases");
  const root =
    "https://github.com/mantra-opnca/mantra/releases/download/v" +
    version +
    "/";
  const bytes = await get(root + "manifest.json");
  const signature = await get(root + "manifest.json.sig");
  if (!keys.some((k) => verify(null, bytes, k, signature)))
    throw Error("invalid manifest signature");
  let m: z.infer<typeof manifest>;
  try {
    m = manifest.parse(JSON.parse(bytes.toString()));
  } catch {
    throw Error("invalid manifest contents");
  }
  const matches = m.assets.filter((a) => a.platform === target);
  if (
    m.version !== version ||
    matches.length !== 1 ||
    !/^(linux|darwin|win32)-(x64|arm64)$/.test(target)
  )
    throw Error("unsupported or ambiguous release target");
  const asset = matches[0];
  const exe = target.startsWith("win32") ? "mantra.exe" : "mantra";
  if (asset.name !== "mantra-" + target + (exe === "mantra" ? "" : ".exe"))
    throw Error("expected raw platform binary");
  if (pin !== undefined && pin !== asset.sha256)
    throw Error("explicit digest mismatch");
  const file = await get(root + asset.name);
  if (createHash("sha256").update(file).digest("hex") !== asset.sha256)
    throw Error("download digest mismatch");
  const dir = mkdtempSync(join(tmpdir(), "mantra-bin-"));
  const path = join(dir, exe);
  writeFileSync(path, file, { mode: 0o755, flag: "wx" });
  if (
    execFileSync(path, ["--version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60000,
    }).trim() !==
    "mantra " + version
  )
    throw Error("binary version mismatch");
  return { dir, path, version, digest: asset.sha256 };
}
