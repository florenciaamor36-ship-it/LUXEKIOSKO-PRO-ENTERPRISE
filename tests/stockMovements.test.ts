import { describe, expect, it } from 'vitest';
import type { StockMovement } from '../types';
import { filterStockMovements, stockMovementLabel, stockMovementsToCsv, stockMovementTotals } from '../utils/stockMovements';

describe('stock movement history helpers', () => {
  it('labels all movement types in Spanish', () => {
    expect(stockMovementLabel('sale')).toBe('Venta');
    expect(stockMovementLabel('sale_void')).toBe('Anulación de venta');
    expect(stockMovementLabel('sale_return')).toBe('Devolución');
    expect(stockMovementLabel('adjustment')).toBe('Ajuste manual');
    expect(stockMovementLabel('purchase')).toBe('Compra recibida');
  });

  it('filters by inclusive local date range, type, and query, and summarizes signed unit deltas', () => {
    const movements: StockMovement[] = [
      { id: 'm1', productId: 'p1', productName: 'Alfajor', quantityDelta: 5, type: 'purchase', referenceId: 'C1', timestamp: new Date(2026, 10, 28, 0, 0) },
      { id: 'm2', productId: 'p1', productName: 'Alfajor', quantityDelta: -2, type: 'sale', referenceId: 'V1', timestamp: new Date(2026, 10, 29, 23, 59) },
      { id: 'm3', productId: 'p2', productName: 'Gaseosa', quantityDelta: -1, type: 'adjustment', referenceId: 'A1', timestamp: new Date(2026, 10, 30, 12, 0), reason: 'Rotura' },
    ];
    const filtered = filterStockMovements(movements, { from: '2026-11-29', to: '2026-11-29', kind: 'sale', query: 'V1' });
    expect(filtered.map(item => item.id)).toEqual(['m2']);
    expect(stockMovementTotals(filtered)).toEqual({ incoming: 0, outgoing: 2 });
    expect(filterStockMovements(movements, { from: '2026-11-30', to: '2026-11-29' })).toEqual([]);
    expect(filterStockMovements(movements, { from: '2026-02-30' })).toEqual([]);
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
