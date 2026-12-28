const TOKEN = /[\p{L}\p{N}\p{M}_]+|\s+|[^\p{L}\p{N}\p{M}_\s]/gu;

/** Splits a line into words, runs of spaces and single symbols. Joined again they give the line. */
export const tokenize = (line: string): string[] => line.match(TOKEN) ?? [];

export const isSpace = (token: string) => token.trim() === '';

/** Gives equal strings the same number, across every list passed in. */
export function intern(...lists: string[][]): Int32Array[] {
  const ids = new Map<string, number>();
  return lists.map((list) => {
    const out = new Int32Array(list.length);
    list.forEach((value, i) => {
      let id = ids.get(value);
      if (id === undefined) ids.set(value, (id = ids.size));
      out[i] = id;
    });
    return out;
  });
}
