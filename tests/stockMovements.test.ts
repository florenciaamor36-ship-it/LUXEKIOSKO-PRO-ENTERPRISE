import { describe, expect, it } from 'vitest';
import type { StockMovement } from '../types';
import { stockMovementLabel, stockMovementsToCsv } from '../utils/stockMovements';

describe('stock movement history helpers', () => {
  it('labels all movement types in Spanish', () => {
    expect(stockMovementLabel('sale')).toBe('Venta');
    expect(stockMovementLabel('sale_void')).toBe('Anulación de venta');
    expect(stockMovementLabel('sale_return')).toBe('Devolución');
    expect(stockMovementLabel('adjustment')).toBe('Ajuste manual');
    expect(stockMovementLabel('purchase')).toBe('Compra recibida');
  });

  it('exports signed quantity as a number and protects text cells from CSV formulas', () => {
    const movement: StockMovement = {
      id: 'm1', productId: 'p1', productName: '=HYPERLINK("x")', quantityDelta: -2,
      type: 'adjustment', referenceId: 'ADJ-1', timestamp: new Date('2026-11-29T12:00:00Z'),
      reason: 'Conteo, faltante',
    };
    const csv = stockMovementsToCsv([movement]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csv).toContain(',-2,');
    expect(csv).toContain('"Conteo, faltante"');
  });
});
