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
const exact = /^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/;
const api = "https://api.github.com/repos/mantra-opnca/mantra/releases";
const release = z.object({
  tag_name: z.string(),
  draft: z.boolean(),
  prerelease: z.boolean(),
});
// The token goes to the API only. Release files are public and need none.
async function query(url: string, token?: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      signal: AbortSignal.timeout(60000),
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: "Bearer " + token } : {}),
      },
    });
    if (response.ok) return await response.json();
  } catch {
    throw Error("release lookup failed");
  }
  if (response.status === 404) throw Error("no published release matches");
  throw Error("release lookup failed with HTTP status " + response.status);
}
// Turns an exact version, a tag, `latest` or a partial version into one exact
// version. The answer is unsigned, so `install` still checks the signed manifest.
export async function resolve(selector: string, token?: string) {
  const name = selector.replace(/^v/, "");
  if (exact.test(name)) return name;
  const partial = /^\d+(?:\.\d+)?$/.test(name);
  if (selector !== "latest" && !partial)
    throw Error("invalid version selector");
  const found: number[][] = [];
  const add = (data: unknown) => {
    const parsed = release.safeParse(data);
    if (!parsed.success) throw Error("release lookup failed");
    const { tag_name, draft, prerelease } = parsed.data;
    if (!draft && !prerelease && /^v\d+\.\d+\.\d+$/.test(tag_name))
      found.push(tag_name.slice(1).split(".").map(Number));
  };
  if (!partial) add(await query(api + "/latest", token));
  else
    for (let page = 1; ; page++) {
      const data = await query(api + "?per_page=100&page=" + page, token);
      if (!Array.isArray(data)) throw Error("release lookup failed");
      data.forEach(add);
      if (data.length < 100) break;
    }
  const prefix = partial ? name.split(".").map(Number) : [];
  const [best] = found
    .filter((v) => prefix.every((x, i) => v[i] === x))
    .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  if (!best) throw Error("no published release matches");
  return best.join(".");
}
export async function install(
  version: string,
  pin?: string,
  keys = trustedKeys,
  get = download,
  target = process.platform + "-" + process.arch,
) {
  if (!exact.test(version)) throw Error("exact version required");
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
