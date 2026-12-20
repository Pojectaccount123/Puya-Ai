// The app's few settings, kept in a small JSON file in its own storage.

import { File, Paths } from 'expo-file-system';
import { useSyncExternalStore } from 'react';

export type Prefs = {
  agreed: boolean;          // read the note on what is sent to Google, and agreed
  voice: 'F' | 'M';
  aloud: boolean;           // answers are read out
  phoneKeyboard: boolean;   // type with the phone's own keyboard instead of the app's Meitei Mayek one
};

const DEFAULTS: Prefs = { agreed: false, voice: 'F', aloud: true, phoneKeyboard: false };
const file = () => new File(Paths.document, 'assistant-prefs.json');

function read(): Prefs {
  try {
    const f = file();
    if (!f.exists) return { ...DEFAULTS };
    const v = JSON.parse(f.textSync());
    return {
      agreed: v.agreed === true,
      voice: v.voice === 'M' ? 'M' : 'F',
      aloud: v.aloud !== false,
      phoneKeyboard: v.phoneKeyboard === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

let current: Prefs | null = null;
const listeners = new Set<() => void>();

export function getPrefs(): Prefs {
  return (current ||= read());
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...getPrefs(), ...patch };
  try { Promise.resolve(file().write(JSON.stringify(current))).catch(() => {}); } catch {}
  listeners.forEach(l => l());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, getPrefs);
}
