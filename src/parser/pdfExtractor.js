import { parseAmount, parseQuantityWithUnit } from './numberParser.js';

let cachedPdfjs = null;
async function getPdfjs() {
  if (cachedPdfjs) return cachedPdfjs;
  const isNodeTest = typeof process !== 'undefined' && Boolean(process.versions?.node) && Boolean(import.meta.env?.VITEST);
  if (isNodeTest) {
    cachedPdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } else {
    const pdfjsLib = await import('pdfjs-dist');
    const workerMod = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
    if (pdfjsLib.GlobalWorkerOptions) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
    }
    cachedPdfjs = pdfjsLib;
  }
  return cachedPdfjs;
}

const DATE_RE = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
const DATE_RANGE_RE = /\d{1,2}\/\d{1,2}\/\d{2,4}\s+to\s+\d{1,2}\/\d{1,2}\/\d{2,4}/i;

/**
 * Groups raw text items from a single page into horizontal visual lines sorted top-to-bottom.
 */
function groupItemsIntoLines(items, yTolerance = 3.5) {
  const sorted = [...items]
    .filter((it) => it.str && it.str.trim() !== '')
    .sort((a, b) => b.y - a.y || a.x - b.x);

  const lines = [];
  for (const item of sorted) {
    const existing = lines.find((line) => Math.abs(line.y - item.y) <= yTolerance);
    if (existing) {
      existing.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.text = line.items.map((i) => i.str.trim()).join(' ');
  }
  return lines;
}

/**
 * Builds column x-bands from detected header items.
 * Right-aligned numeric columns extend slightly left of their header x-position.
 */
function buildColumnBands(headerItems, columnSpecs) {
  const found = [];
  for (const spec of columnSpecs) {
    const match = headerItems.find((it) => spec.match.test(it.str.trim()));
    if (match) {
      found.push({ key: spec.key, x: match.x, numeric: Boolean(spec.numeric) });
    }
  }
  found.sort((a, b) => a.x - b.x);

  return found.map((col, idx) => {
    const prev = found[idx - 1];
    const next = found[idx + 1];
    const minX = prev
      ? col.numeric
        ? prev.x + (col.x - prev.x) * 0.45
        : (prev.x + col.x) / 2
      : 0;
    const maxX = next
      ? next.numeric
        ? col.x + (next.x - col.x) * 0.45
        : (col.x + next.x) / 2
      : Infinity;
    return { key: col.key, x: col.x, minX, maxX, numeric: col.numeric };
  });
}

function assignToColumns(lineItems, bands) {
  const row = {};
  for (const band of bands) row[band.key] = [];

  for (const item of lineItems) {
    const txt = item.str.trim();
    if (!txt) continue;
    let bestBand = bands.find((b) => item.x >= b.minX && item.x < b.maxX);
    if (!bestBand && bands.length > 0) {
      bestBand = bands.reduce((closest, b) =>
        Math.abs(item.x - b.x) < Math.abs(item.x - closest.x) ? b : closest
      );
    }
    if (bestBand) {
      // Ignore stray percentage/tax fragments (e.g. "16%") in numeric columns other than tax
      if (bestBand.numeric && bestBand.key !== 'tax' && /^\d+(?:\.\d+)?%$/i.test(txt)) {
        continue;
      }
      row[bestBand.key].push(txt);
    }
  }

  const joined = {};
  for (const key of Object.keys(row)) {
    joined[key] = row[key].join(' ').trim();
  }
  return joined;
}

const MAIN_COLUMN_SPECS = [
  { key: 'date', match: /^DATE$/i },
  { key: 'particulars', match: /^PARTICULARS$/i },
  { key: 'vchNo', match: /^VCH\s*NO$/i },
  { key: 'refNo', match: /^REF\s*NO$/i },
  { key: 'vchType', match: /^VCH\s*TYPE$/i },
  { key: 'debit', match: /^DEBIT$/i, numeric: true },
  { key: 'credit', match: /^CREDIT$/i, numeric: true },
  { key: 'runningBalance', match: /^RUNNING(?:\s*BALANCE)?$/i, numeric: true },
  { key: 'narration', match: /^NARRATION$/i },
];

const ITEM_COLUMN_SPECS = [
  { key: 'name', match: /^ITEM\/SERVICE$/i },
  { key: 'quantity', match: /^QUANTITY$/i, numeric: true },
  { key: 'rate', match: /^RATE$/i, numeric: true },
  { key: 'discount', match: /^DISCOUNT$/i, numeric: true },
  { key: 'tax', match: /^TAX$/i, numeric: true },
  { key: 'taxAmt', match: /^AMT$|^TAX\s*AMT$/i, numeric: true },
  { key: 'value', match: /^VALUE$/i, numeric: true },
  { key: 'description', match: /^DESCRIPTION$/i },
];

const AMOUNT_TOKEN_RE =
  /\(\s*(?:PKR|RS\.?|₨)?\s*-?(?:[\d,]+(?:\.\d{3})*\.\d{2}|[\d,]+(?:\.\d+)+)\s*\)|(?:PKR|RS\.?|₨)?\s*\(?\s*-?(?:[\d,]+(?:\.\d{3})*\.\d{2}|[\d,]+(?:\.\d+)+)\s*\)?/gi;

function extractAmountsFromLine(text) {
  const tokens = String(text).match(AMOUNT_TOKEN_RE) || [];
  return tokens.map((t) => parseAmount(t)).filter((n) => n !== null);
}

/**
 * Parses a numeric column string that may contain fused amount + running balance + trailing narration
 * (e.g., "1,500,000.00 (1,500,000.00) " or "47,000.00 (1,010,600.00) test").
 */
function parseFusedNumericAndTrailing(raw) {
  const str = String(raw ?? '').trim();
  if (!str) return { primary: null, secondary: null, trailingText: '' };

  const direct = parseAmount(str);
  if (direct !== null) {
    return { primary: direct, secondary: null, trailingText: '' };
  }

  const re = new RegExp(AMOUNT_TOKEN_RE.source, 'gi');
  const amounts = [];
  let lastEnd = 0;
  let match;
  while ((match = re.exec(str)) !== null) {
    const val = parseAmount(match[0]);
    if (val !== null) {
      amounts.push(val);
      lastEnd = re.lastIndex;
    }
  }

  const trailingText = amounts.length > 0 ? str.slice(lastEnd).trim() : '';
  return {
    primary: amounts[0] ?? null,
    secondary: amounts[1] ?? null,
    trailingText,
  };
}

function isMainHeaderLine(line) {
  const t = line.text.toUpperCase();
  return t.includes('DATE') && t.includes('PARTICULARS') && (t.includes('DEBIT') || t.includes('CREDIT'));
}

function isSubHeaderLine(line) {
  const t = line.text.toUpperCase();
  return t.includes('ITEM/SERVICE') && t.includes('QUANTITY') && t.includes('RATE');
}

/**
 * Parses extracted per-page { str, x, y } items into a structured ledger object.
 */
export function extractLedgerFromItems(pagesItems) {
  const meta = {
    company: 'NAYA SAWERA GHOTKI',
    accountName: '',
    accountGroup: '',
    dateRange: '',
  };

  let openingBalance = null;
  let closingBalance = null;
  const reportedTotals = { debit: null, credit: null };
  const entries = [];

  let mainBands = null;
  let itemBands = null;
  let inSubTable = false;
  let currentEntry = null;
  let headerLinesCaptured = false;
  let pendingPreRowNarration = [];

  for (let p = 0; p < pagesItems.length; p++) {
    const lines = groupItemsIntoLines(pagesItems[p]);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const upper = line.text.toUpperCase();

      // Extract document metadata before the first table header
      if (!headerLinesCaptured && !isMainHeaderLine(line)) {
        if (DATE_RANGE_RE.test(line.text)) {
          meta.dateRange = line.text.trim();
        } else if (i === 0 && p === 0) {
          meta.company = line.text.trim();
        } else if (p === 0 && !meta.accountName) {
          meta.accountName = line.text.trim();
        } else if (p === 0 && !meta.accountGroup) {
          meta.accountGroup = line.text.trim();
        }
        continue;
      }

      // Skip lone wrapped header fragments like "RUNNING" above main header or "TAX" above subheader
      if (/^(RUNNING|BALANCE|TAX|AMT)$/i.test(line.text.trim())) {
        continue;
      }

      // Main table header
      if (isMainHeaderLine(line)) {
        headerLinesCaptured = true;
        inSubTable = false;
        const headerItems = [...line.items];
        // Merge wrapped "RUNNING" line right above if present
        if (i > 0 && /^RUNNING$/i.test(lines[i - 1].text.trim())) {
          headerItems.push(...lines[i - 1].items);
        }
        // Merge wrapped "BALANCE" line right below if present
        if (lines[i + 1] && /^BALANCE$/i.test(lines[i + 1].text.trim())) {
          headerItems.push(...lines[i + 1].items);
          i++;
        }
        mainBands = buildColumnBands(headerItems, MAIN_COLUMN_SPECS);
        continue;
      }

      // Opening Balance (only capture initial opening balance, never overwrite mid-table)
      if (upper.includes('OPENING BALANCE')) {
        if (openingBalance === null && entries.length === 0) {
          const amounts = extractAmountsFromLine(line.text);
          if (amounts.length > 0) openingBalance = amounts[amounts.length - 1];
        }
        continue;
      }

      // Current Total
      if (upper.includes('CURRENT TOTAL')) {
        inSubTable = false;
        const amounts = extractAmountsFromLine(line.text);
        if (amounts.length >= 2) {
          reportedTotals.debit = amounts[0];
          reportedTotals.credit = amounts[1];
        } else if (amounts.length === 1) {
          const cols = mainBands ? assignToColumns(line.items, mainBands) : {};
          const colCredit = parseAmount(cols.credit);
          const colDebit = parseAmount(cols.debit);
          if (colCredit !== null && colDebit === null) {
            reportedTotals.credit = colCredit;
          } else {
            reportedTotals.debit = amounts[0];
          }
        }
        continue;
      }

      // Closing Balance
      if (upper.includes('CLOSING BALANCE')) {
        inSubTable = false;
        const amounts = extractAmountsFromLine(line.text);
        if (amounts.length > 0) closingBalance = amounts[amounts.length - 1];
        continue;
      }

      // Sub-table header (handle wrapped "TAX" / "AMT" around it)
      if (isSubHeaderLine(line)) {
        inSubTable = true;
        const subHeaderItems = [...line.items];
        // Check if "AMT" is on the next line
        if (lines[i + 1] && /^AMT$/i.test(lines[i + 1].text.trim())) {
          subHeaderItems.push(...lines[i + 1].items);
          i++;
        }
        itemBands = buildColumnBands(subHeaderItems, ITEM_COLUMN_SPECS);
        continue;
      }

      // Skip lone "TAX" or "AMT" lines adjacent to sub-header
      if (/^(TAX|AMT)$/i.test(line.text.trim())) continue;

      // Check if this is a main voucher row (starts with a date)
      const firstToken = line.items[0]?.str?.trim() || '';
      if (DATE_RE.test(firstToken) && mainBands) {
        inSubTable = false;
        const cols = assignToColumns(line.items, mainBands);
        const debitParsed = parseFusedNumericAndTrailing(cols.debit);
        const creditParsed = parseFusedNumericAndTrailing(cols.credit);
        const balanceParsed = parseFusedNumericAndTrailing(cols.runningBalance);

        const debitVal = debitParsed.primary ?? 0;
        const creditVal = creditParsed.primary ?? 0;
        const balanceVal =
          balanceParsed.primary ?? creditParsed.secondary ?? debitParsed.secondary ?? null;
        const fusedNarration = [
          debitParsed.trailingText,
          creditParsed.trailingText,
          balanceParsed.trailingText,
        ]
          .filter(Boolean)
          .join(' ')
          .trim();

        currentEntry = {
          id: `vch-${entries.length + 1}`,
          date: cols.date || firstToken,
          particulars: cols.particulars || '',
          narration: [...pendingPreRowNarration, cols.narration, fusedNarration]
            .filter(Boolean)
            .join(' ')
            .trim(),
          vchNo: cols.vchNo || '',
          refNo: cols.refNo || '',
          vchType: cols.vchType || '',
          debit: debitVal,
          credit: creditVal,
          runningBalance: balanceVal,
          items: [],
          warnings: [],
        };
        pendingPreRowNarration = [];
        entries.push(currentEntry);
        continue;
      }

      // Otherwise, if inside a sub-table and we have a current entry, parse item or continuation line
      if (inSubTable && currentEntry && itemBands) {
        const cols = assignToColumns(line.items, itemBands);
        const qtyParsed = parseQuantityWithUnit(cols.quantity);
        const rateVal = parseAmount(cols.rate);
        const valueVal = parseAmount(cols.value);
        const discountVal = parseAmount(cols.discount) ?? 0;
        const taxVal = parseAmount(cols.tax) ?? 0;
        const taxAmtVal = parseAmount(cols.taxAmt) ?? 0;

        const hasNumericFields = Boolean(cols.quantity) || rateVal !== null || valueVal !== null;
        if (hasNumericFields) {
          currentEntry.items.push({
            name: cols.name || '',
            qty: qtyParsed.qty,
            unit: qtyParsed.unit,
            rate: rateVal ?? 0,
            discount: discountVal,
            tax: taxVal,
            taxAmt: taxAmtVal,
            value: valueVal ?? (qtyParsed.qty * (rateVal ?? 0)),
            description: cols.description || '',
          });
        } else if (cols.name && currentEntry.items.length > 0) {
          // Multi-line product name continuation
          const lastItem = currentEntry.items[currentEntry.items.length - 1];
          lastItem.name = `${lastItem.name} ${cols.name}`.trim();
          if (cols.description) {
            lastItem.description = `${lastItem.description} ${cols.description}`.trim();
          }
        }
      } else if (
        !inSubTable &&
        mainBands &&
        !/^Page\s+\d+/i.test(line.text.trim()) &&
        !DATE_RANGE_RE.test(line.text)
      ) {
        const cols = assignToColumns(line.items, mainBands);
        if (!currentEntry) {
          if (cols.narration && !cols.vchNo && !cols.debit && !cols.credit && !cols.runningBalance) {
            pendingPreRowNarration.push(cols.narration);
          }
          continue;
        }
        // Wrapped or split narration / particulars / amount continuation for the parent voucher
        if (cols.narration) {
          currentEntry.narration = [currentEntry.narration, cols.narration].filter(Boolean).join(' ').trim();
        }
        if (cols.particulars && !cols.vchNo) {
          currentEntry.particulars = [currentEntry.particulars, cols.particulars].filter(Boolean).join(' ').trim();
        }
        if (currentEntry.debit === 0) {
          const d = parseAmount(cols.debit);
          if (d !== null && d > 0) currentEntry.debit = d;
        }
        if (currentEntry.credit === 0) {
          const c = parseAmount(cols.credit);
          if (c !== null && c > 0) currentEntry.credit = c;
        }
        if (currentEntry.runningBalance === null) {
          const rb = parseAmount(cols.runningBalance);
          if (rb !== null) currentEntry.runningBalance = rb;
        }
      }
    }
  }

  return {
    meta,
    openingBalance: openingBalance ?? 0,
    closingBalance: closingBalance ?? 0,
    reportedTotals,
    entries,
  };
}

/**
 * Extracts a structured ledger from a PDF ArrayBuffer / Uint8Array in-browser.
 */
export async function extractLedgerFromPdf(data) {
  const pdfjsLib = await getPdfjs();
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const loadingTask = pdfjsLib.getDocument({ data: bytes, verbosity: 0, disableWorker: Boolean(import.meta.env?.VITEST) });
  const pdfDoc = await loadingTask.promise;

  const pagesItems = [];
  for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
    const page = await pdfDoc.getPage(pageNum);
    const textContent = await page.getTextContent();
    const items = textContent.items
      .filter((it) => typeof it.str === 'string' && it.str.trim() !== '')
      .map((it) => ({
        str: it.str,
        x: it.transform[4],
        y: it.transform[5],
        width: it.width,
        height: it.height,
      }));
    pagesItems.push(items);
  }

  return extractLedgerFromItems(pagesItems);
}
