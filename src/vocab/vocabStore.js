import { DEFAULT_VOCAB_ENTRIES } from './defaultVocab.js';

const DB_NAME = 'naya_sawera_vocab_db';
const DB_VERSION = 1;
const STORE_NAME = 'vocab';
const LS_VOCAB_KEY = 'ns_urdu_ledger_vocab_v1';
const LS_SETTINGS_KEY = 'ns_urdu_ledger_settings_v1';

export function normalizeKey(source) {
  return String(source || '').trim().toLowerCase();
}

function openVocabDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function seedMap() {
  const map = new Map();
  for (const entry of DEFAULT_VOCAB_ENTRIES) {
    const key = normalizeKey(entry.source);
    if (key) map.set(key, { ...entry, key });
  }
  return map;
}

export async function loadVocabMap() {
  const map = seedMap();

  try {
    const db = await openVocabDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const all = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    for (const item of all) {
      if (item && item.key) map.set(item.key, item);
    }
    return map;
  } catch {
    try {
      const raw = localStorage.getItem(LS_VOCAB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        for (const item of parsed) {
          const key = normalizeKey(item.source);
          if (key) map.set(key, { ...item, key });
        }
      }
    } catch {
      // Ignore storage errors
    }
    return map;
  }
}

export async function saveVocabEntries(entries) {
  const normalized = entries
    .filter((e) => e && e.source && e.urdu)
    .map((e) => ({
      key: normalizeKey(e.source),
      source: String(e.source).trim(),
      urdu: String(e.urdu).trim(),
      category: e.category || 'custom',
    }));

  if (normalized.length === 0) return;

  try {
    const db = await openVocabDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const item of normalized) {
      store.put(item);
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback to localStorage
  }

  try {
    const existing = JSON.parse(localStorage.getItem(LS_VOCAB_KEY) || '[]');
    const merged = new Map(existing.map((e) => [normalizeKey(e.source), e]));
    for (const item of normalized) merged.set(item.key, item);
    localStorage.setItem(LS_VOCAB_KEY, JSON.stringify([...merged.values()]));
  } catch {
    // Ignore storage errors
  }
}

export async function deleteVocabEntry(source) {
  const key = normalizeKey(source);
  try {
    const db = await openVocabDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch {
    // Ignore
  }
  try {
    const existing = JSON.parse(localStorage.getItem(LS_VOCAB_KEY) || '[]');
    const filtered = existing.filter((e) => normalizeKey(e.source) !== key);
    localStorage.setItem(LS_VOCAB_KEY, JSON.stringify(filtered));
  } catch {
    // Ignore
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    return raw ? JSON.parse(raw) : { appsScriptUrl: '', appsScriptToken: '' };
  } catch {
    return { appsScriptUrl: '', appsScriptToken: '' };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function exportVocabJSON(entries) {
  return JSON.stringify(
    entries.map(({ source, urdu, category }) => ({ source, urdu, category: category || 'custom' })),
    null,
    2
  );
}

export function parseVocabJSON(jsonText) {
  const arr = JSON.parse(jsonText);
  if (!Array.isArray(arr)) throw new Error('JSON vocabulary must be an array.');
  return arr
    .filter((e) => e && e.source && e.urdu)
    .map((e) => ({
      source: String(e.source).trim(),
      urdu: String(e.urdu).trim(),
      category: e.category || 'custom',
    }));
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function exportVocabCSV(entries) {
  const header = 'source,urdu,category';
  const rows = entries.map((e) =>
    [escapeCsvCell(e.source), escapeCsvCell(e.urdu), escapeCsvCell(e.category || 'custom')].join(',')
  );
  return [header, ...rows].join('\n');
}

export function parseVocabCSV(csvText) {
  const lines = String(csvText)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const results = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (i === 0 && line.toLowerCase().startsWith('source,')) continue;
    const cols = [];
    let cur = '';
    let inQuotes = false;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '"' && line[c + 1] === '"') {
        cur += '"';
        c++;
      } else if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur);
    if (cols[0] && cols[1]) {
      results.push({
        source: cols[0].trim(),
        urdu: cols[1].trim(),
        category: (cols[2] || 'custom').trim(),
      });
    }
  }
  return results;
}
