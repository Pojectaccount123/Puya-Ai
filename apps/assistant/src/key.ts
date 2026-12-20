// The person's own Gemini API key, kept in the phone's secure storage (encrypted with a key held in the
// Android Keystore). It never leaves the phone except in the header of requests to Google's Gemini API.

import * as SecureStore from 'expo-secure-store';
import { useSyncExternalStore } from 'react';

const NAME = 'gemini-api-key';
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

let current: string | null | undefined;          // undefined: not read yet
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

export async function loadKey(): Promise<string | null> {
  if (current !== undefined) return current;
  try {
    current = (await SecureStore.getItemAsync(NAME, OPTIONS)) || null;
  } catch {
    // Unreadable (for example after the phone's keystore was reset): start again without a key.
    current = null;
    SecureStore.deleteItemAsync(NAME, OPTIONS).catch(() => {});
  }
  notify();
  return current;
}

export async function saveKey(key: string) {
  await SecureStore.setItemAsync(NAME, key, OPTIONS);
  current = key;
  notify();
}

export async function removeKey() {
  await SecureStore.deleteItemAsync(NAME, OPTIONS);
  current = null;
  notify();
}

// The key as saved, if it has been read (for hiding it in reports).
export const savedKey = () => current ?? null;

// undefined while the key is being read, then the key or null.
export function useKey(): string | null | undefined {
  return useSyncExternalStore(l => { listeners.add(l); return () => listeners.delete(l); }, () => current);
}

// What was pasted, without spaces, line breaks or quotes around it.
export const tidyKey = (s: string) => s.replace(/\s+/g, '').replace(/^["'`]+|["'`]+$/g, '');

// Google's keys are 39 characters (AIza…) or longer; anything else is not a key.
export const looksLikeKey = (s: string) => /^[A-Za-z0-9._\-]{30,256}$/.test(s);

export const maskKey = (k: string) => '•••• ' + k.slice(-4);
