import { z } from "zod";
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,62}$/);
const file = z
  .string()
  .min(1)
  .refine((s) =>
    s
      .split("/")
      .every((x) => /^[.a-zA-Z0-9_-]+$/.test(x) && x !== "." && x !== ".."),
  );
const rule = z.strictObject({
  field: z.string().regex(/^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9_-]+)*$/),
  tolerance: z
    .strictObject({
      absolute: z.number().nonnegative(),
      relative: z.number().nonnegative(),
      reason: z.string().trim().min(1),
    })
    .optional(),
});
export const declaration = z.strictObject({
  schema: z.literal(1),
  runs: z
    .array(
      z.strictObject({
        id,
        needs: z.array(id).default([]),
        source: z.union([
          z.strictObject({ project: file, step: id }),
          z.strictObject({
            model: file,
            events: file,
            analysis: file,
            runtime: file.optional(),
          }),
        ]),
        outputs: z.array(rule).min(1),
      }),
    )
    .min(1),
});
export type Run = z.infer<typeof declaration>["runs"][number];
export const analysis = z
  .strictObject({
    schema_version: z.literal("mantra.step-analysis/v1alpha1"),
    command: z.enum(["fit", "simulate"]),
    arguments: z.array(z.string()),
  })
  .superRefine((a, c) => {
    const seen = new Set();
    for (let i = 0; i < a.arguments.length; i += 2) {
      const [flag, value] = a.arguments.slice(i);
      if (
        seen.has(flag) ||
        !(
          a.command === "fit"
            ? ["--max-iterations", "--threads"]
            : ["--seed", "--replicates", "--threads"]
        ).includes(flag) ||
        !/^\d+$/.test(value) ||
        !Number.isSafeInteger(Number(value)) ||
        (flag !== "--seed" && Number(value) < 1)
      )
        c.addIssue({ code: "custom", message: "unsupported arguments" });
      seen.add(flag);
    }
    if (a.command === "simulate" && !seen.has("--seed"))
      c.addIssue({ code: "custom", message: "seed required" });
  });
export function order(runs: Run[], ids?: string[]) {
  const map = new Map(runs.map((r) => [r.id, r]));
  if (map.size !== runs.length || ids?.length === 0)
    throw Error("duplicate run or empty selection");
  const active = new Set<string>(),
    done = new Set<Run>();
  function visit(key: string) {
    const r = map.get(key);
    if (!r || active.has(key)) throw Error("unknown run or dependency cycle");
    if (done.has(r)) return;
    active.add(key);
    r.needs.forEach(visit);
    active.delete(key);
    done.add(r);
  }
  runs.forEach((r) => visit(r.id));
  done.clear();
  (ids ?? [...map.keys()]).forEach(visit);
  return [...done];
}
