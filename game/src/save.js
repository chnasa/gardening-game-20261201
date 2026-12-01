// Save/load for Mossbell Allotments: versioned JSON in localStorage,
// written atomically through a temp key then renamed, with a backup key
// to fall back on. Only plain data is stored (never live objects); the
// world's seeded rng resumes from its saved stream position, so a loaded
// game replays exactly the weather its seed had coming.
import { deserializeWorld, serializeWorld } from './world.js';

export const SAVE_KEY = 'mossbell-save-v1';
export const SAVE_TMP_KEY = 'mossbell-save-v1.tmp';
export const SAVE_BAK_KEY = 'mossbell-save-v1.bak';

export function saveGame(world) {
  try {
    const json = serializeWorld(world);
    localStorage.setItem(SAVE_TMP_KEY, json);
    const previous = localStorage.getItem(SAVE_KEY);
    if (previous) localStorage.setItem(SAVE_BAK_KEY, previous);
    localStorage.setItem(SAVE_KEY, json);
    localStorage.removeItem(SAVE_TMP_KEY);
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err && err.message ? err.message : err) };
  }
}

export function loadGame() {
  for (const key of [SAVE_KEY, SAVE_BAK_KEY]) {
    try {
      const json = localStorage.getItem(key);
      if (!json) continue;
      return { ok: true, world: deserializeWorld(json), fromBackup: key === SAVE_BAK_KEY };
    } catch {
      // Corrupt slot: try the backup next, then report nothing usable.
    }
  }
  return { ok: false, reason: 'No save found.' };
}

export function hasSave() {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY) || localStorage.getItem(SAVE_BAK_KEY));
  } catch {
    return false;
  }
}
