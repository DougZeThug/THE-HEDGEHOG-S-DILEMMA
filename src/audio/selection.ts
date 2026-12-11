/**
 * Where a voice comes from, in order:
 *  1. the recorded performance chosen for this moment;
 *  2. another recorded performance of the same phrase;
 *  3. the browser's own speech, only if the visitor turned it on;
 *  4. a recorded texture for this manner of speaking, or synthesis.
 * Recordings always win over browser speech.
 */
export type Source =
  | { kind: 'recording'; file: string }
  | { kind: 'texture'; file: string }
  | { kind: 'speech' }
  | { kind: 'synth' };

export interface SourceQuery {
  manifest: Record<string, string[]>;
  /** e.g. `phrase:stay` or a fragment id. */
  assetKey?: string | undefined;
  /** Recorded files for this phrase, best first for the current context. */
  performances?: string[] | undefined;
  text: string | null;
  kind: string;
  speechFallback: boolean;
  speechAvailable: boolean;
  /** Never substitute a recording (e.g. a hummed tune that must be known exactly). */
  synthOnly?: boolean | undefined;
  /** An index below n (a take chosen at random). */
  pick: (n: number) => number;
}

const NON_VERBAL = new Set(['laugh', 'murmur', 'breath', 'hum']);

export function chooseSource(q: SourceQuery): Source {
  if (q.synthOnly) return { kind: 'synth' };
  const available = (q.assetKey && q.manifest[q.assetKey]) || [];
  if (available.length) {
    const wanted = q.performances?.find((f) => available.includes(f));
    return { kind: 'recording', file: wanted ?? available[Math.min(available.length - 1, Math.max(0, q.pick(available.length)))] };
  }
  if (q.text && q.speechFallback && q.speechAvailable && !NON_VERBAL.has(q.kind)) return { kind: 'speech' };
  const textures = q.manifest[`style:${q.kind}`] ?? [];
  return textures.length ? { kind: 'texture', file: textures[q.pick(textures.length)] } : { kind: 'synth' };
}

/**
 * What to fetch first on arrival, and what can wait. Every texture and sound, and the first
 * take of each phrase, come first (with 37 recorded lines, two each would be about 3.8 MB on a
 * phone); the other takes follow a few at a time while the room is quiet, and any take chosen
 * before then is fetched when it is needed.
 */
export function preloadStages(manifest: Record<string, string[]>): { first: string[]; rest: string[] } {
  const first: string[] = [], rest: string[] = [];
  for (const [key, files] of Object.entries(manifest)) {
    // A memory's sounds (a vignette's voices too) are fetched when it is prepared, never on arrival.
    if (key.startsWith('mem:') || key.startsWith('vig:')) continue;
    if (!key.startsWith('phrase:')) first.push(...files);
    else {
      first.push(...files.slice(0, 1));
      rest.push(...files.slice(1));
    }
  }
  return { first, rest };
}
