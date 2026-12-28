import { normalizeKey } from './vocabStore.js';

const PURE_NUMERIC_OR_DATE_RE = /^[\s\d.,/()-]+$/;

function isTranslatableText(str) {
  const s = String(str || '').trim();
  if (!s) return false;
  if (PURE_NUMERIC_OR_DATE_RE.test(s)) return false;
  return /[a-zA-Z]/.test(s);
}

/**
 * Collects unique unmapped party names, particulars, voucher types, and item names.
 * Strictly excludes amounts, balances, dates, and quantities.
 */
export function collectUnmappedTerms(ledger, vocabMap) {
  const seen = new Map();

  const consider = (raw, category) => {
    const source = String(raw || '').trim();
    if (!isTranslatableText(source)) return;
    const key = normalizeKey(source);
    if (vocabMap.has(key) || seen.has(key)) return;
    seen.set(key, { key, source, category, urdu: '' });
  };

  if (ledger.meta) {
    consider(ledger.meta.company, 'label');
    consider(ledger.meta.accountName, 'customer');
    consider(ledger.meta.accountGroup, 'label');
  }

  for (const entry of ledger.entries || []) {
    consider(entry.particulars, 'narration');
    if (entry.narration) consider(entry.narration, 'narration');
    consider(entry.vchType, 'label');
    for (const item of entry.items || []) {
      consider(item.name, 'sku');
      if (item.unit) consider(item.unit, 'unit');
    }
  }

  return [...seen.values()];
}

/**
 * Translates a term using the vocabulary map, falling back to original English if unmapped.
 */
export function translateTerm(raw, vocabMap, fallback = '') {
  const source = String(raw || '').trim();
  if (!source) return fallback;
  const hit = vocabMap.get(normalizeKey(source));
  return hit?.urdu || source;
}

/**
 * Batch POSTs {"items": [...]} (names/narrations only, never amounts/balances)
 * to a user-configured Google Apps Script Web App URL.
 * Handles CORS / redirect quirks cleanly without throwing.
 */
export async function translateViaAppsScript(items, { url, token = '', fetchImpl = fetch } = {}) {
  if (!url || !url.trim()) {
    return { ok: false, error: 'Google Apps Script URL is not configured.', translations: {} };
  }
  if (!items || items.length === 0) {
    return { ok: true, error: null, translations: {} };
  }

  const payload = { items };
  if (token && token.trim()) {
    payload.token = token.trim();
  }

  try {
    const response = await fetchImpl(url.trim(), {
      method: 'POST',
      // text/plain avoids CORS preflight OPTIONS failures on Google Apps Script Web Apps
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Apps Script returned HTTP ${response.status}. You can still edit Urdu names manually below.`,
        translations: {},
      };
    }

    const data = await response.json();
    const translations = data?.translations && typeof data.translations === 'object'
      ? data.translations
      : data && typeof data === 'object' && !Array.isArray(data)
        ? data
        : {};

    return { ok: true, error: null, translations };
  } catch (err) {
    return {
      ok: false,
      error: `Apps Script request failed (${err?.message || 'CORS or network error'}). You can still edit Urdu names manually below.`,
      translations: {},
    };
  }
}
