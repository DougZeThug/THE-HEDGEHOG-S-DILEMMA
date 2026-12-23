/** The entry at `key`, which the caller knows is there: a missing one is a bug, so it throws. */
export function must<K, V>(map: ReadonlyMap<K, V>, key: K): V {
  const v = map.get(key);
  if (v === undefined) throw new Error(`Nothing at ${String(key)}`);
  return v;
}

/** A value the caller knows is present: null or undefined is a bug, so it throws. */
export function present<T>(v: T | null | undefined, what: string): T {
  if (v === null || v === undefined) throw new Error(`Missing ${what}`);
  return v;
}

/** The list at `key`, made empty and kept there if there was none. */
export function listAt<K, V>(map: Map<K, V[]>, key: K): V[] {
  let list = map.get(key);
  if (!list) {
    list = [];
    map.set(key, list);
  }
  return list;
}
