import { describe, expect, it } from 'vitest';
import { netSalesForDay } from '../utils/revenue';
import type { Sale, SaleReturn, SaleVoid } from '../types';

const timestamp = (date: Date, hour: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, 0, 0);

describe('netSalesForDay', () => {
  it('deducts voids and returns on their posting day without rewriting original sale day', () => {
    const today = new Date(2026, 10, 29, 12);
    const yesterday = new Date(2026, 10, 28, 12);
    const sales: Sale[] = [
      { id: 'S1', timestamp: timestamp(today, 9), items: [], total: 100, paymentMethod: 'cash', registerId: '1' },
      { id: 'S2', timestamp: timestamp(today, 10), items: [], total: 200, paymentMethod: 'card', registerId: '1' },
      { id: 'S3', timestamp: timestamp(yesterday, 11), items: [], total: 300, paymentMethod: 'transfer', registerId: '1' },
    ];
    const voids: SaleVoid[] = [
      { id: 'V1', saleId: 'S1', timestamp: timestamp(today, 13), reason: 'Error en caja', paymentMethod: 'cash', cashReversed: 100 },
    ];
    const returns: SaleReturn[] = [
      { id: 'R1', saleId: 'S2', registerId: '1', timestamp: timestamp(today, 14), reason: 'Producto devuelto', paymentMethod: 'card', items: [], total: 50, externalRefundPending: true },
      { id: 'R2', saleId: 'S3', registerId: '1', timestamp: timestamp(today, 15), reason: 'Cambio', paymentMethod: 'transfer', items: [], total: 40, externalRefundPending: false },
    ];

    expect(netSalesForDay(today, sales, voids, returns)).toBe(110);
    expect(netSalesForDay(yesterday, sales, voids, returns)).toBe(300);
  });

  it('returns zero for a day with no sales adjustments', () => {
    expect(netSalesForDay(new Date(2026, 10, 29), [], [], [])).toBe(0);
  });
});
