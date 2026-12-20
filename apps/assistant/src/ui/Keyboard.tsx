// The app's own keyboards: Romanised (English letters in, Meitei Mayek out) and Meitei Mayek letters.
// It opens on Meitei Mayek letters, then on the one used last.

import { useState } from 'react';
import { Keypad, type Edit } from './Keypad';
import { RomanPad } from './RomanPad';

let last: 'roman' | 'mayek' = 'mayek';

export function Keyboard({ cursor, onKey, onDone }: { cursor: number; onKey: (e: Edit) => void; onDone: () => void }) {
  const [layout, setLayout] = useState(last);
  const use = (l: typeof last) => { last = l; setLayout(l); };
  return layout === 'roman'
    ? <RomanPad cursor={cursor} onKey={onKey} onDone={onDone} onSwitch={() => use('mayek')} />
    : <Keypad onKey={onKey} onDone={onDone} onSwitch={() => use('roman')} />;
}
