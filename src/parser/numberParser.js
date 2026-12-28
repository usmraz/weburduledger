/**
 * Robustly parses accounting amounts including PKR prefixes, comma-thousands,
 * dot-separated thousands (e.g., "217.600.00"), and parenthesized negatives.
 */
export function parseAmount(raw) {
  if (raw === null || raw === undefined) return null;
  let str = String(raw).trim();
  if (!str || str === '-' || str === '—') return null;

  let negative = false;
  // Strip leading currency prefix if outside parentheses, e.g. "PKR(963,600.00)"
  str = str.replace(/^(PKR|RS\.?|₨)\s*/i, '').trim();

  if (str.startsWith('(') && str.endsWith(')')) {
    negative = true;
    str = str.slice(1, -1).trim();
  }

  // Strip currency prefixes and whitespace inside parentheses, e.g. "(PKR963,600.00)"
  str = str.replace(/^(PKR|RS\.?|₨)\s*/i, '').trim();
  if (str.startsWith('-')) {
    negative = true;
    str = str.slice(1).trim();
  }

  // Must contain at least one digit
  if (!/\d/.test(str)) return null;

  // Handle dot-separated thousands like "217.600.00" or "1.234.567.89"
  const dotParts = str.split('.');
  if (dotParts.length > 2) {
    const decimalPart = dotParts.pop();
    const intPart = dotParts.join('').replace(/,/g, '');
    str = `${intPart}.${decimalPart}`;
  } else {
    str = str.replace(/,/g, '');
  }

  // Remove any trailing CR/DR markers if attached
  str = str.replace(/\s*(CR|DR)$/i, '').trim();

  const num = Number(str);
  if (!Number.isFinite(num)) return null;
  return negative ? -Math.abs(num) : num;
}

/**
 * Formats a numeric amount with 2 decimal places and comma separators.
 */
export function formatAmount(value, decimals = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '0.00';
  }
  const num = Number(value);
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/**
 * Formats an accounting balance, rendering negative (credit/payable) values in parentheses.
 */
export function formatAccountingBalance(value, decimals = 2) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return '0.00';
  }
  const num = Number(value);
  if (num < 0) {
    return `(${formatAmount(Math.abs(num), decimals)})`;
  }
  return formatAmount(num, decimals);
}

/**
 * Parses quantity strings like "4.00 Pcs", "2.00 nos", or "10".
 */
export function parseQuantityWithUnit(raw) {
  if (raw === null || raw === undefined) return { qty: 0, unit: '' };
  const str = String(raw).trim();
  if (!str) return { qty: 0, unit: '' };

  const match = str.match(/^([\d,]+(?:\.\d+)?)\s*(.*)$/);
  if (!match) return { qty: 0, unit: str };

  const qty = parseAmount(match[1]) ?? 0;
  const unit = (match[2] || '').trim();
  return { qty, unit };
}
