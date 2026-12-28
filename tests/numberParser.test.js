import { describe, it, expect } from 'vitest';
import { parseAmount, formatAmount, parseQuantityWithUnit } from '../src/parser/numberParser.js';

describe('numberParser', () => {
  it('parses standard comma-separated amounts and PKR prefixes', () => {
    expect(parseAmount('PKR232,400.00')).toBe(232400);
    expect(parseAmount('PKR 86,300.00')).toBe(86300);
    expect(parseAmount('1,550.00')).toBe(1550);
    expect(parseAmount('0.00')).toBe(0);
  });

  it('parses dot-separated thousands balances like 217.600.00, 33.000.00, and 4.700.00', () => {
    expect(parseAmount('217.600.00')).toBe(217600);
    expect(parseAmount('33.000.00')).toBe(33000);
    expect(parseAmount('4.700.00')).toBe(4700);
    expect(parseAmount('1.234.567.89')).toBe(1234567.89);
    expect(parseAmount('PKR217.600.00')).toBe(217600);
    expect(parseAmount('(PKR33.000.00)')).toBe(-33000);
  });

  it('handles negative/parentheses and blank/invalid strings', () => {
    expect(parseAmount('(5,000.00)')).toBe(-5000);
    expect(parseAmount('(PKR963,600.00)')).toBe(-963600);
    expect(parseAmount('(PKR1,015,600.00)')).toBe(-1015600);
    expect(parseAmount('(1,500,000.00)')).toBe(-1500000);
    expect(parseAmount('PKR(963,600.00)')).toBe(-963600);
    expect(parseAmount('( PKR 963,600.00 )')).toBe(-963600);
    expect(parseAmount('-1,200.50')).toBe(-1200.5);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('-')).toBeNull();
    expect(parseAmount(null)).toBeNull();
  });

  it('formats numbers cleanly for display', () => {
    expect(formatAmount(232400)).toBe('232,400.00');
    expect(formatAmount(1550)).toBe('1,550.00');
    expect(formatAmount(0)).toBe('0.00');
  });

  it('parses quantity with unit strings like 4.00 Pcs and 2.00 nos', () => {
    expect(parseQuantityWithUnit('4.00 Pcs')).toEqual({ qty: 4, unit: 'Pcs' });
    expect(parseQuantityWithUnit('2.00 nos')).toEqual({ qty: 2, unit: 'nos' });
    expect(parseQuantityWithUnit('10')).toEqual({ qty: 10, unit: '' });
  });
});
