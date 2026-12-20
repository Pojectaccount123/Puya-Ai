// The spellings the Romanised keyboard offers for a typed word: the transliterator's options, with the
// ones that are real words first (most frequent first), then the rest in the transliterator's own order.

import { getWordOptions } from './transliterator';
import list from './mayek_words.json';

let rank: Map<string, number> | null = null;

export function candidates(roman: string): string[] {
  rank ||= new Map(list.words.split(' ').map((w, i) => [w, i] as [string, number]));
  const r = rank;
  return getWordOptions(roman)
    .map((o, i) => ({ mayek: o.mayek, i, r: r.get(o.mayek) ?? Infinity }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(o => o.mayek);
}
