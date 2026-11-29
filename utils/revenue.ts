import type { Sale, SaleReturn, SaleVoid } from '../types';

export function netSalesForDay(day: Date, sales: Sale[], voids: SaleVoid[], returns: SaleReturn[]): number {
  const target = day.toDateString();
  const sameDay = (timestamp: Date | string) => new Date(timestamp).toDateString() === target;
  const grossSales = sales
    .filter(sale => sameDay(sale.timestamp))
    .reduce((sum, sale) => sum + sale.total, 0);
  const fullVoids = voids
    .filter(record => sameDay(record.timestamp))
    .reduce((sum, record) => sum + (sales.find(sale => sale.id === record.saleId)?.total || record.cashReversed), 0);
  const partialReturns = returns
    .filter(record => sameDay(record.timestamp))
    .reduce((sum, record) => sum + record.total, 0);
  return grossSales - fullVoids - partialReturns;
}
