export const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** The artifact db's update: nested objects merge key by key instead of being replaced. */
export function mergeDeep(
  target: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out = { ...target };
  for (const [k, v] of Object.entries(patch)) {
    const cur = out[k];
    out[k] = isPlainObject(v) && isPlainObject(cur) ? mergeDeep(cur, v) : v;
  }
  return out;
}

/** A deep copy of a JSON value. */
export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o)) as T;
