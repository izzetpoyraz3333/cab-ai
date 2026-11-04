/*
 * Word-level diff (longest common subsequence) for comparing two versions of a text. Inputs
 * are capped so a pathological pair can't make the O(n·m) table explode.
 */

export type DiffPart = { type: "same" | "added" | "removed"; text: string };

const MAX_TOKENS = 1500;

/** Words and the whitespace after them stay together, so joining the parts restores the text. */
function tokens(s: string) {
  return (s.match(/\S+\s*|\s+/g) ?? []).slice(0, MAX_TOKENS);
}

export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokens(before);
  const b = tokens(after);
  const key = (t: string) => t.trim().toLowerCase();
  // lcs[i][j] = length of the LCS of a[i:] and b[j:]
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = key(a[i]) === key(b[j]) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

  const out: DiffPart[] = [];
  const push = (type: DiffPart["type"], text: string) => {
    const last = out[out.length - 1];
    if (last?.type === type) last.text += text;
    else out.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (key(a[i]) === key(b[j])) {
      push("same", b[j]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) push("removed", a[i++]);
    else push("added", b[j++]);
  }
  while (i < a.length) push("removed", a[i++]);
  while (j < b.length) push("added", b[j++]);
  return out;
}

/** Share of the longer text that is unchanged, 0–100. */
export function similarity(parts: DiffPart[]) {
  const len = (type: DiffPart["type"]) => parts.filter((p) => p.type === type).reduce((n, p) => n + p.text.length, 0);
  const same = len("same");
  const total = same + Math.max(len("added"), len("removed"));
  return total === 0 ? 100 : Math.round((same / total) * 100);
}
