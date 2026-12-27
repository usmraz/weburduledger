const DB_NAME = 'naya_sawera_history_db';
const DB_VERSION = 1;
const STORE_NAME = 'history';
const LS_HISTORY_KEY = 'ns_urdu_ledger_history_v1';

export const MAX_HISTORY_ITEMS = 50;

function openHistoryDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function sortNewestFirst(entries) {
  return [...entries].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

function readLocalStorageHistory() {
  try {
    const raw = localStorage.getItem(LS_HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalStorageHistory(entries) {
  try {
    localStorage.setItem(LS_HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

export function buildHistorySnapshot({ fileName, ledger, timestamp = Date.now(), id }) {
  const audit = ledger?.audit || {};
  const meta = ledger?.meta || {};
  const totals = ledger?.totals || {};
  return {
    id: id || `run-${timestamp}-${Math.random().toString(36).slice(2, 8)}`,
    timestamp,
    sourceFileName: fileName || 'ledger.pdf',
    accountTitle: meta.accountName || meta.company || 'Ledger',
    dateRange: meta.dateRange || '',
    openingBalance: audit.opening ?? ledger?.openingBalance ?? 0,
    totalDebits: audit.totalDebits ?? 0,
    totalCredits: audit.totalCredits ?? 0,
    totalDiscount: totals.totalDiscount ?? 0,
    closingBalance: audit.actualClosing ?? ledger?.closingBalance ?? 0,
    auditStatus: audit.passed ? 'matched' : 'warning',
    ledger,
  };
}

export async function loadHistoryList() {
  try {
    const db = await openHistoryDB();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const all = await new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return sortNewestFirst(all).slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return sortNewestFirst(readLocalStorageHistory()).slice(0, MAX_HISTORY_ITEMS);
  }
}

async function persistCappedList(entries) {
  const capped = sortNewestFirst(entries).slice(0, MAX_HISTORY_ITEMS);

  try {
    const db = await openHistoryDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const item of capped) {
      store.put(item);
    }
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback to localStorage
  }

  writeLocalStorageHistory(capped);
  return capped;
}

export async function saveHistoryEntry(snapshot) {
  if (!snapshot || !snapshot.id) return [];
  const existing = await loadHistoryList();
  const byId = new Map(existing.map((item) => [item.id, item]));
  byId.set(snapshot.id, snapshot);
  return persistCappedList([...byId.values()]);
}

export async function deleteHistoryEntry(id) {
  const existing = await loadHistoryList();
  const filtered = existing.filter((item) => item.id !== id);
  return persistCappedList(filtered);
}

export async function clearHistory() {
  try {
    const db = await openHistoryDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch {
    // Ignore
  }
  writeLocalStorageHistory([]);
}

export function exportHistoryJSON(entries) {
  return JSON.stringify(sortNewestFirst(entries), null, 2);
}

export function parseHistoryJSON(jsonText) {
  const arr = JSON.parse(jsonText);
  if (!Array.isArray(arr)) throw new Error('History backup JSON must be an array.');
  return arr
    .filter((item) => item && item.id && item.ledger)
    .map((item) => ({
      ...item,
      timestamp: Number(item.timestamp) || Date.now(),
      auditStatus: item.auditStatus === 'matched' ? 'matched' : 'warning',
    }));
}

export async function importHistoryEntries(entries) {
  const existing = await loadHistoryList();
  const byId = new Map(existing.map((item) => [item.id, item]));
  for (const item of entries) {
    if (item && item.id && item.ledger) {
      byId.set(item.id, item);
    }
  }
  return persistCappedList([...byId.values()]);
}
